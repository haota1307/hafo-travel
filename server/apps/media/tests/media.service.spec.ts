import {
  BadRequestException,
  BadGatewayException,
  ConflictException,
  GatewayTimeoutException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { v2 as cloudinary } from 'cloudinary';

import { MEDIA_UPLOAD_MAX_BYTES } from '@common/constants/media.constants';

import { CloudinaryProvider } from '@media/providers/cloudinary.provider';
import { MediaRepository } from '@media/repositories/media.repository';
import { MediaService } from '@media/services/media.service';

const credentials = {
  CLOUD_NAME: 'media-test',
  API_KEY: 'test-key',
  API_SECRET: 'test-secret',
};

const mediaId = 'a4a3832b-b348-477e-b54e-46e45a665442';
const publicId = `media/${mediaId}`;
const actorUserId = 'editor-1';
const confirmRequest = { mediaId, actorUserId };
const pending = {
  mediaId,
  publicId,
  ownerUserId: actorUserId,
  expectedFormat: 'png',
  status: 'pending',
};

const publicImage = {
  mediaId,
  url: `https://res.cloudinary.com/media-test/image/upload/v1/${publicId}.png`,
  format: 'png',
  bytes: 4000,
  width: 80,
  height: 60,
};

const ready = {
  ...pending,
  status: 'ready',
  image: {
    ...publicImage,
    assetId: 'provider-asset-id',
  },
};

function cloudinaryImage(
  overrides: {
    format?: string;
    bytes?: number;
    secure_url?: string;
    public_id?: string;
  } = {},
) {
  return Response.json({
    asset_id: ready.image.assetId,
    public_id: publicId,
    resource_type: 'image',
    type: 'upload',
    secure_url: publicImage.url,
    bytes: publicImage.bytes,
    format: publicImage.format,
    width: publicImage.width,
    height: publicImage.height,
    ...overrides,
  });
}

describe('MediaService', () => {
  const repository = {
    createPending: jest.fn(),
    getById: jest.fn(),
    markReady: jest.fn(),
  };
  let module: TestingModule;
  let service: MediaService;
  let fetchImage: jest.SpiedFunction<typeof fetch>;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        CloudinaryProvider,
        MediaService,
        { provide: MediaRepository, useValue: repository },
        {
          provide: ConfigService,
          useValue: new ConfigService({ CLOUDINARY_CONFIG: credentials }),
        },
      ],
    }).compile();
    service = module.get(MediaService);
  });

  beforeEach(() => {
    jest.resetAllMocks();
    fetchImage = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Unexpected Cloudinary request'));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await module.close();
  });

  it.each([
    { mimeType: 'image/png', format: 'png', transformation: undefined },
    {
      mimeType: 'image/vnd.microsoft.icon',
      format: 'ico',
      transformation: undefined,
    },
    { mimeType: 'image/x-icon', format: 'ico', transformation: undefined },
    { mimeType: 'image/svg+xml', format: 'svg', transformation: 'fl_sanitize' },
  ])(
    'stores the owner and signs the allowed format and upload options for $mimeType',
    async ({ mimeType, format, transformation }) => {
      const upload = await service.createUpload({
        actorUserId,
        mimeType,
        bytes: 4000,
      });
      const { api_key: apiKey, signature, ...signedFields } = upload.fields;

      expect(upload.uploadUrl).toBe(
        'https://api.cloudinary.com/v1_1/media-test/image/upload',
      );
      expect(apiKey).toBe(credentials.API_KEY);
      expect(signedFields).toMatchObject({
        public_id: `media/${upload.mediaId}`,
        allowed_formats: format,
        type: 'upload',
        overwrite: 'false',
      });
      expect(signedFields.transformation).toBe(transformation);
      expect(signature).toBe(
        cloudinary.utils.api_sign_request(signedFields, credentials.API_SECRET),
      );
      expect(JSON.stringify(upload)).not.toContain(credentials.API_SECRET);
      expect(
        Date.parse(upload.expiresAt) / 1000 - Number(signedFields.timestamp),
      ).toBe(3600);
      expect(repository.createPending).toHaveBeenCalledWith({
        mediaId: upload.mediaId,
        publicId: signedFields.public_id,
        ownerUserId: actorUserId,
        expectedFormat: format,
      });
    },
  );

  it('keeps pending images out of lookups and prevents another user from confirming', async () => {
    repository.getById.mockResolvedValue(pending);

    await expect(service.getMediaById(mediaId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.confirmUpload(
        { ...confirmRequest, actorUserId: 'another-editor' },
        {},
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(fetchImage).not.toHaveBeenCalled();
    expect(repository.markReady).not.toHaveBeenCalled();
  });

  it.each([{ format: 'jpg' }, { bytes: MEDIA_UPLOAD_MAX_BYTES + 1 }])(
    'keeps the upload pending when Cloudinary reports invalid metadata %j',
    async (overrides) => {
      repository.getById.mockResolvedValue(pending);
      fetchImage.mockResolvedValueOnce(cloudinaryImage(overrides));

      await expect(
        service.confirmUpload(confirmRequest, {}),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.markReady).not.toHaveBeenCalled();
    },
  );

  it.each([
    { public_id: 'media/another-upload' },
    { secure_url: 'http://example.test/image.png' },
    { secure_url: 'https://user:pass@example.test/image.png' },
    { secure_url: '/image.png' },
  ])(
    'rejects a mismatched image or unsafe provider URL %j',
    async (overrides) => {
      repository.getById.mockResolvedValue(pending);
      fetchImage.mockResolvedValueOnce(cloudinaryImage(overrides));

      await expect(
        service.confirmUpload(confirmRequest, {}),
      ).rejects.toBeInstanceOf(BadGatewayException);
      expect(repository.markReady).not.toHaveBeenCalled();
    },
  );

  it('confirms after Cloudinary returns missing and then rate limited for the same image', async () => {
    repository.getById.mockResolvedValue(pending);
    repository.markReady.mockResolvedValue(ready);
    fetchImage
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(cloudinaryImage());

    await expect(service.confirmUpload(confirmRequest, {})).resolves.toEqual(
      publicImage,
    );
    expect(fetchImage).toHaveBeenCalledTimes(3);
    expect(repository.markReady).toHaveBeenCalledWith(
      mediaId,
      actorUserId,
      expect.objectContaining({
        assetId: ready.image.assetId,
        bytes: publicImage.bytes,
      }),
      expect.any(String),
    );
    expect(fetchImage).toHaveBeenCalledWith(
      `https://api.cloudinary.com/v1_1/media-test/resources/image/upload/${encodeURIComponent(publicId)}`,
      expect.objectContaining({
        headers: { Authorization: 'Basic dGVzdC1rZXk6dGVzdC1zZWNyZXQ=' },
      }),
    );
  });

  it('keeps the image pending after a prolonged Cloudinary failure and confirms the same ID later', async () => {
    repository.getById.mockResolvedValue(pending);
    repository.markReady.mockResolvedValue(ready);
    fetchImage.mockImplementation(
      async () => new Response(null, { status: 503 }),
    );

    await expect(
      service.confirmUpload(confirmRequest, {}),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(service.getMediaById(mediaId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(fetchImage).toHaveBeenCalledTimes(3);

    fetchImage.mockResolvedValueOnce(cloudinaryImage());
    await expect(service.confirmUpload(confirmRequest, {})).resolves.toEqual(
      publicImage,
    );
  });

  it('looks up Cloudinary only once when an upstream caller owns retries', async () => {
    repository.getById.mockResolvedValue(pending);
    fetchImage.mockImplementation(
      async () => new Response(null, { status: 404 }),
    );

    await expect(
      service.confirmUpload(confirmRequest, { retryOwned: true }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(fetchImage).toHaveBeenCalledTimes(1);
  });

  it('cancels a slow Cloudinary lookup within the request deadline', async () => {
    repository.getById.mockResolvedValue(pending);
    let observedSignal: AbortSignal | undefined;
    fetchImage.mockImplementation(
      (_url, options) =>
        new Promise<Response>((_resolve, reject) => {
          observedSignal = options?.signal ?? undefined;
          observedSignal?.addEventListener('abort', () =>
            reject(observedSignal?.reason),
          );
        }),
    );

    await expect(
      service.confirmUpload(confirmRequest, { deadline: Date.now() + 100 }),
    ).rejects.toBeInstanceOf(GatewayTimeoutException);
    expect(observedSignal?.aborted).toBe(true);
    expect(fetchImage).toHaveBeenCalledTimes(1);
  });

  it('does not retry Cloudinary authorization or malformed responses', async () => {
    repository.getById.mockResolvedValue(pending);
    fetchImage
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(new Response('invalid JSON'));

    await expect(
      service.confirmUpload(confirmRequest, {}),
    ).rejects.toBeInstanceOf(BadGatewayException);
    expect(fetchImage).toHaveBeenCalledTimes(1);

    await expect(
      service.confirmUpload(confirmRequest, {}),
    ).rejects.toBeInstanceOf(BadGatewayException);
    expect(fetchImage).toHaveBeenCalledTimes(2);
  });

  it('returns the saved image for concurrent confirmations and later retries', async () => {
    repository.getById
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(pending)
      .mockResolvedValue(ready);
    repository.markReady
      .mockResolvedValueOnce(ready)
      .mockResolvedValueOnce(null);
    fetchImage.mockImplementation(async () => cloudinaryImage());

    await expect(
      Promise.all([
        service.confirmUpload(confirmRequest, {}),
        service.confirmUpload(confirmRequest, {}),
      ]),
    ).resolves.toEqual([publicImage, publicImage]);
    await expect(service.confirmUpload(confirmRequest, {})).resolves.toEqual(
      publicImage,
    );
    await expect(service.getMediaById(mediaId)).resolves.toEqual(publicImage);
    expect(fetchImage).toHaveBeenCalledTimes(2);
  });

  it('returns the saved image when another confirmation finishes during a failed lookup', async () => {
    repository.getById
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(pending)
      .mockResolvedValue(ready);
    repository.markReady.mockResolvedValue(ready);
    let finishSecondLookup!: (response: Response) => void;
    const secondLookup = new Promise<Response>((resolve) => {
      finishSecondLookup = resolve;
    });
    fetchImage
      .mockResolvedValueOnce(cloudinaryImage())
      .mockReturnValueOnce(secondLookup);

    const first = service.confirmUpload(confirmRequest, { retryOwned: true });
    const second = service.confirmUpload(confirmRequest, { retryOwned: true });

    await expect(first).resolves.toEqual(publicImage);
    finishSecondLookup(new Response(null, { status: 503 }));
    await expect(second).resolves.toEqual(publicImage);
  });

  it('reports unavailable when Cloudinary credentials are absent', () => {
    const provider = new CloudinaryProvider(
      new ConfigService({
        CLOUDINARY_CONFIG: { CLOUD_NAME: '', API_KEY: '', API_SECRET: '' },
      }),
    );

    expect(() => provider.createUpload(publicId, 'png')).toThrow(
      ServiceUnavailableException,
    );
  });
});
