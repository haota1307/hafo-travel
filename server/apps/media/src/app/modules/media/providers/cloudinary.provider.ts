import {
  BadGatewayException,
  ConflictException,
  GatewayTimeoutException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isURL } from 'class-validator';
import { v2 as cloudinary } from 'cloudinary';

import { MEDIA_CONFIRMATION_RETRY_STATUSES } from '@common/constants/media.constants';
import type { MediaImageMetadata } from '@common/schemas/media-asset.schema';
import { retryRead } from '@common/utils/retry.util';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import type { CloudinaryConfiguration } from '@media/config/cloudinary.configuration';

const cloudinaryApi = 'https://api.cloudinary.com';
const uploadSignatureLifetimeSeconds = 3600;
const imageLookupTimeoutMs = 5000;

function isSecureImageUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    isURL(value, {
      protocols: ['https'],
      require_protocol: true,
      require_valid_protocol: true,
      disallow_auth: true,
    })
  );
}

function isImageDimension(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

@Injectable()
export class CloudinaryProvider {
  private readonly config: CloudinaryConfiguration;

  constructor(configuration: ConfigService) {
    this.config =
      configuration.getOrThrow<CloudinaryConfiguration>('CLOUDINARY_CONFIG');
  }

  createUpload(publicId: string, format: string) {
    const { cloudName, apiKey, apiSecret } = this.requireCredentials();
    const timestamp = Math.floor(Date.now() / 1000);
    const fields = {
      timestamp: String(timestamp),
      public_id: publicId,
      type: 'upload',
      overwrite: 'false',
      allowed_formats: format,
      ...(format === 'svg' ? { transformation: 'fl_sanitize' } : {}),
    };
    const signature = cloudinary.utils.api_sign_request(fields, apiSecret);
    const expiresAt = new Date(
      (timestamp + uploadSignatureLifetimeSeconds) * 1000,
    );

    return {
      uploadUrl: `${cloudinaryApi}/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      fields: { ...fields, api_key: apiKey, signature },
      expiresAt: expiresAt.toISOString(),
    };
  }

  async getImage(
    publicId: string,
    context: GrpcCallContext,
  ): Promise<MediaImageMetadata> {
    const { cloudName, apiKey, apiSecret } = this.requireCredentials();
    const url = `${cloudinaryApi}/v1_1/${encodeURIComponent(cloudName)}/resources/image/upload/${encodeURIComponent(publicId)}`;
    const credentials = Buffer.from(`${apiKey}:${apiSecret}`).toString(
      'base64',
    );

    return retryRead(
      (signal) => this.lookupImage(url, credentials, publicId, signal),
      {
        ...context,
        isTransient: (error) =>
          error instanceof HttpException &&
          MEDIA_CONFIRMATION_RETRY_STATUSES.some(
            (status) => status === error.getStatus(),
          ),
      },
    );
  }

  private async lookupImage(
    url: string,
    credentials: string,
    publicId: string,
    attempt: AbortSignal,
  ): Promise<MediaImageMetadata> {
    const signal = AbortSignal.any([
      attempt,
      AbortSignal.timeout(imageLookupTimeoutMs),
    ]);
    let response: Response;
    let body: string | undefined;

    try {
      response = await fetch(url, {
        headers: { Authorization: `Basic ${credentials}` },
        redirect: 'error',
        signal,
      });

      if (response.ok) {
        body = await response.text();
      } else {
        await response.body?.cancel();
      }
    } catch {
      if (signal.aborted) {
        throw new GatewayTimeoutException();
      }

      throw new ServiceUnavailableException('Cloudinary image lookup failed');
    }

    if (response.status === 404) {
      throw new ConflictException('Uploaded image is not available yet');
    }
    if ([408, 429, 500, 502, 503, 504].includes(response.status)) {
      throw new ServiceUnavailableException('Cloudinary image lookup failed');
    }
    if (body === undefined) {
      throw new BadGatewayException('Cloudinary rejected the image lookup');
    }

    let result: unknown;

    try {
      result = JSON.parse(body);
    } catch {
      throw new BadGatewayException('Invalid Cloudinary image metadata');
    }

    return this.readImageMetadata(result, publicId);
  }

  private requireCredentials() {
    const cloudName = this.config.CLOUD_NAME.trim();
    const apiKey = this.config.API_KEY.trim();
    const apiSecret = this.config.API_SECRET.trim();

    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException('Media upload is not configured');
    }

    return { cloudName, apiKey, apiSecret };
  }

  private readImageMetadata(
    result: unknown,
    publicId: string,
  ): MediaImageMetadata {
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new BadGatewayException('Invalid Cloudinary image metadata');
    }

    const {
      asset_id: assetId,
      public_id: imagePublicId,
      resource_type: resourceType,
      type,
      secure_url: url,
      format,
      bytes,
      width,
      height,
    } = result as Record<string, unknown>;

    if (
      imagePublicId !== publicId ||
      resourceType !== 'image' ||
      type !== 'upload' ||
      typeof assetId !== 'string' ||
      !assetId ||
      !isSecureImageUrl(url) ||
      typeof format !== 'string' ||
      typeof bytes !== 'number' ||
      !Number.isSafeInteger(bytes) ||
      bytes < 1 ||
      !isImageDimension(width) ||
      !isImageDimension(height)
    ) {
      throw new BadGatewayException('Invalid Cloudinary image metadata');
    }

    return { assetId, url, format, bytes, width, height };
  }
}
