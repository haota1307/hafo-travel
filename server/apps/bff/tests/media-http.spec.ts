import { randomBytes } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import type { Metadata } from '@grpc/grpc-js';
import {
  Controller,
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { GrpcMethod, type GrpcOptions } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_ISSUER,
  ACCESS_TOKEN_MAX_AGE_SECONDS,
} from '@common/constants/access-token.constants';
import { HTTP_MESSAGE } from '@common/constants/enum/http-message.enum';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { MEDIA_UPLOAD_MAX_BYTES } from '@common/constants/media.constants';
import { AuthorizationService } from '@common/guards/authorization.service';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { UserGuard } from '@common/guards/user.guard';
import { ExceptionInterceptor } from '@common/interceptors/exception.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';
import {
  MEDIA_SERVICE_METHODS,
  MEDIA_SERVICE_NAME,
  type MediaServiceClient,
} from '@common/interfaces/grpc/media/v1/media';
import { LoggerMiddleware } from '@common/middlewares/logger.middleware';
import { PROCESS_ID_METADATA } from '@common/utils/rpc.util';

import { MediaModule } from '@bff/media/media.module';

async function freePort() {
  const server = createServer();

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );

  return port;
}

describe('BFF media HTTP API', () => {
  const actorUserId = 'media-uploader';
  const profileId = '68a3f2f1b3e811435a8ad006';
  const mediaId = 'd2d51882-1ff6-4388-a6af-86e171000001';
  const file = { mimeType: 'image/png', bytes: 512 };
  const upload = {
    mediaId,
    uploadUrl: 'https://api.cloudinary.com/v1_1/example/image/upload',
    fields: { public_id: 'media/test-image', signature: 'fixture-signature' },
    expiresAt: '2030-01-01T00:00:00.000Z',
  };
  const image = {
    mediaId,
    url: 'https://res.cloudinary.com/example/image/upload/media/test-image.png',
    format: 'png',
    bytes: file.bytes,
    width: 120,
    height: 80,
  };
  const createUpload = jest.fn().mockReturnValue(upload);
  const confirmUpload = jest.fn().mockReturnValue(image);
  const getMediaById = jest.fn().mockReturnValue(image);
  const permissions = jest.fn<Promise<PERMISSION[]>, []>();
  let rpcApp: INestMicroservice;
  let app: INestApplication;
  let baseUrl: string;
  let token: string;

  @Controller()
  class MediaRpcFixture {
    @GrpcMethod(MEDIA_SERVICE_NAME, MEDIA_SERVICE_METHODS.CREATE_UPLOAD)
    createUpload(
      input: Parameters<MediaServiceClient['createUpload']>[0],
      metadata: Metadata,
    ) {
      return createUpload(input, metadata.get(PROCESS_ID_METADATA)[0]);
    }

    @GrpcMethod(MEDIA_SERVICE_NAME, MEDIA_SERVICE_METHODS.CONFIRM_UPLOAD)
    confirmUpload(input: Parameters<MediaServiceClient['confirmUpload']>[0]) {
      return confirmUpload(input);
    }

    @GrpcMethod(MEDIA_SERVICE_NAME, MEDIA_SERVICE_METHODS.GET_MEDIA_BY_ID)
    getMediaById(input: Parameters<MediaServiceClient['getMediaById']>[0]) {
      return getMediaById(input);
    }
  }

  function request(path: string, method: 'GET' | 'POST', body?: object) {
    const headers = new Headers();

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    if (body) {
      headers.set('Content-Type', 'application/json');
    }

    return fetch(`${baseUrl}/api/media/${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  beforeAll(async () => {
    const options = grpcOptions(GRPC_SERVICES.MEDIA_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const service = await Test.createTestingModule({
      controllers: [MediaRpcFixture],
    }).compile();
    rpcApp = service.createNestMicroservice<GrpcOptions>({
      ...options,
      logger: false,
    });
    await rpcApp.listen();

    const gateway = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({ GRPC_SERV: { [GRPC_SERVICES.MEDIA_SERVICE]: options } }),
          ],
        }),
        JwtModule.register({
          secret: randomBytes(32).toString('hex'),
          signOptions: {
            algorithm: 'HS256',
            issuer: ACCESS_TOKEN_ISSUER,
            audience: ACCESS_TOKEN_AUDIENCE,
            expiresIn: ACCESS_TOKEN_MAX_AGE_SECONDS,
          },
          verifyOptions: {
            algorithms: ['HS256'],
            issuer: ACCESS_TOKEN_ISSUER,
            audience: ACCESS_TOKEN_AUDIENCE,
          },
        }),
        MediaModule,
      ],
      providers: [
        { provide: AuthorizationService, useValue: { permissions } },
        { provide: APP_GUARD, useClass: UserGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
      ],
    }).compile();
    app = gateway.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    app.useGlobalInterceptors(
      new ExceptionInterceptor(),
      new HttpResponseInterceptor(),
    );
    const middleware = new LoggerMiddleware();
    app.use(middleware.use.bind(middleware));

    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    token = app.get(JwtService).sign({ sub: actorUserId, profileId });
    permissions.mockResolvedValue([
      PERMISSION.MEDIA_UPLOAD,
      PERMISSION.MEDIA_GET_BY_ID,
    ]);
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await rpcApp?.close();
    }
  });

  it('requires an access token before issuing upload credentials', async () => {
    token = '';

    expect((await request('uploads', 'POST', file)).status).toBe(401);
    expect(createUpload).not.toHaveBeenCalled();
  });

  it('allows dashboard avatar uploads for raster images using the signed-in owner', async () => {
    permissions.mockResolvedValue([PERMISSION.UI_DASHBOARD]);
    expect(
      (
        await request('avatar/uploads', 'POST', {
          ...file,
          mimeType: 'image/svg+xml',
        })
      ).status,
    ).toBe(400);

    expect((await request('avatar/uploads', 'POST', file)).status).toBe(201);
    expect(createUpload).toHaveBeenCalledWith(
      expect.objectContaining({ actorUserId, ...file }),
      expect.anything(),
    );

    permissions.mockResolvedValue([]);
    expect((await request('avatar/uploads', 'POST', file)).status).toBe(403);
  });

  it('enforces independent upload and read permissions', async () => {
    permissions.mockResolvedValue([PERMISSION.MEDIA_GET_BY_ID]);

    expect((await request('uploads', 'POST', file)).status).toBe(403);
    expect((await request(`uploads/${mediaId}/confirm`, 'POST')).status).toBe(
      403,
    );
    expect(createUpload).not.toHaveBeenCalled();
    expect(confirmUpload).not.toHaveBeenCalled();

    permissions.mockResolvedValue([PERMISSION.MEDIA_UPLOAD]);

    expect((await request(mediaId, 'GET')).status).toBe(403);
    expect(getMediaById).not.toHaveBeenCalled();
  });

  it('rejects unsupported upload input and invalid UUID versions before forwarding', async () => {
    expect(
      (await request('uploads', 'POST', { ...file, mimeType: 'image/gif' }))
        .status,
    ).toBe(400);
    expect(
      (
        await request('uploads', 'POST', {
          ...file,
          bytes: MEDIA_UPLOAD_MAX_BYTES + 1,
        })
      ).status,
    ).toBe(400);
    expect((await request('uploads/not-a-uuid/confirm', 'POST')).status).toBe(
      400,
    );
    expect(
      (await request(mediaId.replace('-4388-', '-5388-'), 'GET')).status,
    ).toBe(400);
    expect(createUpload).not.toHaveBeenCalled();
    expect(confirmUpload).not.toHaveBeenCalled();
    expect(getMediaById).not.toHaveBeenCalled();
  });

  it.each([file.mimeType, 'image/svg+xml'])(
    'issues signed fields for %s using the authenticated actor and correlation metadata',
    async (mimeType) => {
      const response = await request('uploads', 'POST', {
        ...file,
        mimeType,
        actorUserId: 'different-user',
        publicId: 'arbitrary/path',
      });

      expect(response.status).toBe(201);
      expect(response.headers.get('cache-control')).toBe('no-store');
      const body = (await response.json()) as { processId?: string };
      expect(body).toMatchObject({
        code: HTTP_MESSAGE.SUCCESS,
        data: upload,
        processId: expect.any(String),
      });
      expect(createUpload).toHaveBeenCalledWith(
        { ...file, mimeType, actorUserId },
        body.processId,
      );
    },
  );

  it('confirms as the authenticated actor and reads an image by ID', async () => {
    const confirmed = await request(
      `uploads/${mediaId.toUpperCase()}/confirm`,
      'POST',
      { actorUserId: 'different-user' },
    );
    const fetched = await request(mediaId, 'GET');

    for (const response of [confirmed, fetched]) {
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      await expect(response.json()).resolves.toMatchObject({
        code: HTTP_MESSAGE.SUCCESS,
        data: image,
      });
    }

    expect(confirmUpload).toHaveBeenCalledWith({ mediaId, actorUserId });
    expect(getMediaById).toHaveBeenCalledWith({ mediaId });
  });
});
