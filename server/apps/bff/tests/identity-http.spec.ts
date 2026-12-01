import { randomBytes } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import type { Metadata } from '@grpc/grpc-js';
import {
  ConflictException,
  Controller,
  ForbiddenException,
  type INestApplication,
  type INestMicroservice,
  Logger,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import {
  ClientGrpcProxy,
  GrpcMethod,
  type GrpcOptions,
} from '@nestjs/microservices';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { type ClientSession, Types } from 'mongoose';

import { AuthorizationCache } from '@common/configuration/authorization-cache.config';
import { AuthorizationService } from '@common/guards/authorization.service';
import { AccessTokenModule } from '@common/configuration/access-token.config';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_ISSUER,
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  REFRESH_TOKEN_AUDIENCE,
  REFRESH_TOKEN_USE,
} from '@common/constants/access-token.constants';
import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import { ROLE, PERMISSION } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { UserGuard } from '@common/guards/user.guard';
import { ExceptionInterceptor } from '@common/interceptors/exception.interceptor';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';
import type { ResponseDto } from '@common/interfaces/gateway/response.interface';
import {
  AUDIT_SERVICE_NAME,
  AUDIT_SERVICE_METHODS,
  AUDIT_V1_PACKAGE_NAME,
  type AuditEvent,
  type ListAuditEventsRequest,
  type ListAuditEventsResponse,
} from '@common/interfaces/grpc/audit/v1/audit';
import {
  IDENTITY_SERVICE_NAME,
  IDENTITY_SERVICE_METHODS,
  IDENTITY_V1_PACKAGE_NAME,
  type IdentityServiceClient,
  type InternalUser,
  type InternalUserTarget,
  type InviteInternalUserRequest,
  type ListInternalUsersRequest,
  type LoginRequest,
  type UpdateInternalUserRequest,
} from '@common/interfaces/grpc/identity/v1/identity';
import { LoggerMiddleware } from '@common/middlewares/logger.middleware';
import type { UserWithRoles } from '@common/schemas/user.schema';
import { PROCESS_ID_METADATA, requestGrpcData } from '@common/utils/rpc.util';

import { AuditController as BffAuditController } from '@bff/audit/controllers/audit.controller';
import { AuthController as BffAuthController } from '@bff/auth/controllers/auth.controller';
import { RoleController as BffRoleController } from '@bff/role/controllers/role.controller';
import { InternalUserController as BffInternalUserController } from '@bff/user/controllers/internal-user.controller';
import { UserController as BffUserController } from '@bff/user/controllers/user.controller';
import { AuditOutboxService } from '@identity/audit-outbox/services/audit-outbox.service';
import { AuthController as RpcAuthController } from '@identity/auth/controllers/auth.controller';
import { AuthService } from '@identity/auth/services/auth.service';
import { RoleController as RpcRoleController } from '@identity/role/controllers/role.controller';
import { RoleRepository } from '@identity/role/repositories/role.repository';
import { RoleService } from '@identity/role/services/role.service';
import { CustomerController } from '@identity/user/controllers/customer.controller';
import { UserController as RpcUserController } from '@identity/user/controllers/user.controller';
import { UserRepository } from '@identity/user/repositories/user.repository';
import { ManagedAccountService } from '@identity/user/services/managed-account.service';
import { UserService } from '@identity/user/services/user.service';

async function freePort(): Promise<number> {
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

const auditEvent = {
  eventId: 'd2d51882-1ff6-4388-a6af-86e171000001',
  schemaVersion: 1,
  source: 'identity',
  occurredAt: '2026-11-27T03:15:00.000Z',
  actor: { userId: 'admin-1', displayName: 'Quản trị viên' },
  action: 'role.update',
  target: {
    type: 'role',
    id: '000000000000000000000001',
    displayNameVi: 'Điều hành',
  },
  changes: { roleUpdated: { displayNameVi: { after: 'Điều hành' } } },
  processId: 'original-write-process',
} satisfies AuditEvent;

const listAuditEvents = jest
  .fn<ListAuditEventsResponse, [ListAuditEventsRequest, string]>()
  .mockReturnValue({
    events: [auditEvent],
    nextCursor: 'next-page',
    actionCounts: [],
  });

@Controller()
class AuditRpcFixture {
  @GrpcMethod(AUDIT_SERVICE_NAME, AUDIT_SERVICE_METHODS.LIST_AUDIT_EVENTS)
  list(request: ListAuditEventsRequest, metadata: Metadata) {
    return listAuditEvents(
      request,
      String(metadata.get(PROCESS_ID_METADATA)[0] ?? ''),
    );
  }
}

const internalUser = {
  userId: 'pending-user',
  firstName: 'Internal',
  lastName: 'User',
  email: 'internal@example.test',
  role: {
    id: new Types.ObjectId().toHexString(),
    name: 'operations',
    displayName: 'Operations',
    displayNameVi: 'Điều hành',
    displayNameEn: 'Operations',
  },
  status: 'pending',
  accessProtected: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} satisfies InternalUser;

const listInternalUsers = jest.fn((request: ListInternalUsersRequest) => ({
  users: request.actorUserId ? [internalUser] : [],
}));

const updateAccountProfile = jest.fn((request: UpdateInternalUserRequest) => ({
  ...internalUser,
  ...request,
}));

@Controller()
class InternalUserRpcFixture {
  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.GET_INTERNAL_USER)
  get(request: InternalUserTarget) {
    return { user: { ...internalUser, userId: request.userId } };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.LIST_INTERNAL_USERS,
  )
  list(request: ListInternalUsersRequest) {
    return listInternalUsers(request);
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.UPDATE_INTERNAL_USER,
  )
  updateInternal(request: UpdateInternalUserRequest) {
    return { user: updateAccountProfile(request) };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.INVITE_INTERNAL_USER,
  )
  invite(request: InviteInternalUserRequest) {
    return {
      user: {
        ...internalUser,
        firstName: request.firstName,
        email: request.email,
      },
      invitationDelivery: 'unconfirmed',
    };
  }
}

describe('BFF HTTP over real gRPC services', () => {
  let app: INestApplication;
  let userApp: INestMicroservice;
  let userClient: ClientGrpcProxy;
  let auditClient: ClientGrpcProxy;
  let baseUrl: string;
  const entries = new Map<string, unknown>();
  const cache = {
    userKey: AuthorizationCache.prototype.userKey,
    roleKey: AuthorizationCache.prototype.roleKey,
    async read<T>(key: string, load: () => Promise<T>) {
      if (!entries.has(key)) {
        entries.set(key, structuredClone(await load()));
      }

      return entries.get(key) as T;
    },
    async change<T>(key: string, write: () => Promise<T>) {
      const result = await write();
      entries.delete(key);

      return result;
    },
  };
  const profileId = new Types.ObjectId();
  const mockSession = {} as ClientSession;
  const auditActor = { actorUserId: 'test-administrator' };
  const outbox = {
    transact: jest.fn(
      async (
        _context: unknown,
        write: (session: ClientSession) => Promise<{ value: unknown }>,
      ) => (await write(mockSession)).value,
    ),
  };
  const fixture: UserWithRoles = {
    _id: profileId,
    id: profileId.toHexString(),
    userId: 'fixture-user',
    email: 'user@example.com',
    firstName: 'First',
    lastName: 'Last',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
    roles: [
      {
        _id: new Types.ObjectId(),
        id: 'role-1',
        name: ROLE.ADMINISTRATOR,
        description: 'Administrator',
        permissions: Object.values(PERMISSION),
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-02T00:00:00Z'),
      },
    ],
  };
  const repository = {
    listCustomers: jest.fn().mockResolvedValue({ customers: [], total: 0 }),
    exists: jest.fn().mockResolvedValue(false),
    create: jest.fn().mockResolvedValue(fixture),
    getByUserId: jest.fn(async (id: string, includePhoneNumber = false) =>
      id === fixture.userId
        ? {
            ...fixture,
            ...(includePhoneNumber && { phoneNumber: '+84 901 234 567' }),
            roles: fixture.roles.filter((role) => storedRoles.has(role.id)),
          }
        : null,
    ),
    getAccessTarget: jest.fn(
      async (
        id: string,
      ): Promise<
        | (Pick<UserWithRoles, 'userId' | 'initialAdministrator'> &
            Partial<Pick<UserWithRoles, 'firstName' | 'lastName' | 'roles'>>)
        | null
      > =>
        id === fixture.userId
          ? {
              userId: id,
              initialAdministrator: fixture.initialAdministrator,
              firstName: fixture.firstName,
              lastName: fixture.lastName,
              roles: fixture.roles,
            }
          : null,
    ),
    setRoles: jest.fn(async (id: string, roles: Types.ObjectId[]) => {
      if (id !== fixture.userId) {
        return null;
      }

      fixture.roles = [...storedRoles.values()].filter((role) =>
        roles.some((roleId) => roleId.equals(role._id)),
      );

      return fixture;
    }),
  };
  const administrator = fixture.roles[0];
  administrator.id = administrator._id.toString();
  const clientRoleId = new Types.ObjectId();
  const clientRole: (typeof fixture.roles)[number] = {
    ...administrator,
    _id: clientRoleId,
    id: clientRoleId.toHexString(),
    name: ROLE.CLIENT,
    description: 'Client',
    permissions: [],
  };
  const storedRoles = new Map([
    [administrator.id, administrator],
    [clientRole.id, clientRole],
  ]);
  type RoleInput = Pick<
    typeof administrator,
    | 'name'
    | 'displayName'
    | 'displayNameVi'
    | 'displayNameEn'
    | 'description'
    | 'permissions'
  >;

  const roleRepository = {
    isAssigned: jest.fn(async (id: string) =>
      fixture.roles.some((role) => role.id === id),
    ),
    getAll: jest.fn(async () => [...storedRoles.values()]),
    getById: jest.fn(async (id: string) => {
      const role = storedRoles.get(id);

      return role && { ...role };
    }),
    getMemberCounts: jest.fn(async (ids: Types.ObjectId[]) =>
      ids.flatMap((_id) =>
        fixture.roles.some((role) => role._id.equals(_id))
          ? [{ _id, count: 1 }]
          : [],
      ),
    ),
    create: jest.fn(async (data: RoleInput) => {
      if ([...storedRoles.values()].some((role) => role.name === data.name)) {
        throw { code: 11000 };
      }

      const _id = new Types.ObjectId();
      const role = {
        ...data,
        _id,
        id: _id.toString(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      storedRoles.set(role.id, role);

      return role;
    }),
    update: jest.fn(
      async (
        id: string,
        data: Partial<RoleInput>,
        currentPermissions?: PERMISSION[],
      ) => {
        const role = storedRoles.get(id);

        if (
          !role ||
          (currentPermissions &&
            (role.permissions.length !== currentPermissions.length ||
              currentPermissions.some(
                (permission, index) => role.permissions[index] !== permission,
              )))
        ) {
          return null;
        }

        Object.assign(role, data);

        return role;
      },
    ),
    delete: jest.fn(async (id: string) => {
      const role = storedRoles.get(id);
      storedRoles.delete(id);

      return role;
    }),
  };
  const loginInput = {
    email: fixture.email,
    password: 'a long password used by the test fixture',
  };
  const accessKey = randomBytes(32).toString('base64url');
  const refreshKey = randomBytes(32).toString('base64url');
  const accessSigner = new JwtService({
    secret: accessKey,
    signOptions: { algorithm: 'HS256' },
  });
  const refreshSigner = new JwtService({
    secret: refreshKey,
    signOptions: { algorithm: 'HS256' },
  });
  const previousAccessKey = process.env['AC_TOKEN_KEY'];

  function issueAccessToken(
    claims: Record<string, unknown> = {},
    options?: JwtSignOptions,
  ) {
    const now = Math.floor(Date.now() / 1000);

    return accessSigner.sign(
      {
        iss: ACCESS_TOKEN_ISSUER,
        aud: ACCESS_TOKEN_AUDIENCE,
        sub: fixture.userId,
        profileId: fixture.id,
        roleId: administrator.id,
        iat: now,
        exp: now + ACCESS_TOKEN_MAX_AGE_SECONDS,
        ...claims,
      },
      options,
    );
  }

  function issueRefreshToken(jti: string) {
    return refreshSigner.sign(
      {
        iss: ACCESS_TOKEN_ISSUER,
        aud: REFRESH_TOKEN_AUDIENCE,
        tokenUse: REFRESH_TOKEN_USE,
        jti,
      },
      { expiresIn: 86400 },
    );
  }

  const tokenPair = {
    accessToken: issueAccessToken(),
    refreshToken: issueRefreshToken('initial-refresh-credential'),
    accessExpiresIn: ACCESS_TOKEN_MAX_AGE_SECONDS,
    refreshExpiresIn: 86400,
  };
  const refreshedPair = {
    ...tokenPair,
    accessToken: issueAccessToken({
      jti: 'refreshed-credential',
      tokenUse: 'access',
    }),
    refreshToken: issueRefreshToken('rotated-refresh-credential'),
  };
  const authService = {
    login: jest.fn(async ({ email, password }: LoginRequest) => {
      if (email !== loginInput.email || password !== loginInput.password) {
        throw new UnauthorizedException(CODE_ERROR.INVALID_CREDENTIALS);
      }

      return tokenPair;
    }),
    refreshSession: jest.fn(async (refreshToken: string) => {
      if (refreshToken !== tokenPair.refreshToken) {
        throw new UnauthorizedException('Authentication is required');
      }

      return refreshedPair;
    }),
    logout: jest.fn().mockResolvedValue({}),
  };
  let users: IdentityServiceClient;

  function postAuth(path: string, input: object) {
    return fetch(`${baseUrl}/api/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Connection: 'close' },
      body: JSON.stringify(input),
    });
  }

  function getProtected(path: string, accessToken = tokenPair.accessToken) {
    return fetch(`${baseUrl}/api/${path}`, {
      headers: { Authorization: `Bearer ${accessToken}`, Connection: 'close' },
    });
  }

  function writeRole(
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    id?: string,
    body?: object,
  ) {
    const path = id ? `role/${id}` : 'role';

    return fetch(`${baseUrl}/api/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${tokenPair.accessToken}`,
        'Content-Type': 'application/json',
        Connection: 'close',
      },
      body: body && JSON.stringify(body),
    });
  }

  beforeAll(async () => {
    jest.spyOn(Logger, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger, 'error').mockImplementation(() => undefined);
    const endpoint = { host: '127.0.0.1', port: await freePort() };
    const userOptions = grpcOptions(GRPC_SERVICES.IDENTITY_SERVICE, endpoint);
    const auditOptions = grpcOptions(GRPC_SERVICES.AUDIT_SERVICE, endpoint);
    userClient = new ClientGrpcProxy(userOptions.options);
    auditClient = new ClientGrpcProxy(auditOptions.options);
    users = userClient.getService<IdentityServiceClient>(IDENTITY_SERVICE_NAME);

    const userModule = await Test.createTestingModule({
      controllers: [
        RpcUserController,
        CustomerController,
        RpcRoleController,
        RpcAuthController,
        InternalUserRpcFixture,
        AuditRpcFixture,
      ],
      providers: [
        UserService,
        {
          provide: ManagedAccountService,
          useValue: { updateProfile: updateAccountProfile },
        },
        RoleService,
        { provide: AuthorizationCache, useValue: cache },
        { provide: RoleRepository, useValue: roleRepository },
        { provide: UserRepository, useValue: repository },
        { provide: AuthService, useValue: authService },
        { provide: AuditOutboxService, useValue: outbox },
      ],
    }).compile();
    userApp = userModule.createNestMicroservice<GrpcOptions>({
      ...userOptions,
      options: {
        ...userOptions.options,
        package: [IDENTITY_V1_PACKAGE_NAME, AUDIT_V1_PACKAGE_NAME],
        protoPath: [userOptions, auditOptions].flatMap(
          ({ options }) => options.protoPath ?? [],
        ),
      },
      logger: false,
    });
    userApp.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await userApp.listen();

    process.env['AC_TOKEN_KEY'] = accessKey;
    const bffModule = await Test.createTestingModule({
      imports: [AccessTokenModule],
      controllers: [
        BffUserController,
        BffRoleController,
        BffAuthController,
        BffInternalUserController,
        BffAuditController,
      ],
      providers: [
        AuthorizationService,
        { provide: AuthorizationCache, useValue: cache },
        { provide: GRPC_SERVICES.IDENTITY_SERVICE, useValue: userClient },
        { provide: GRPC_SERVICES.AUDIT_SERVICE, useValue: auditClient },
        { provide: APP_GUARD, useClass: UserGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
      ],
    }).compile();
    app = bffModule.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    const middleware = new LoggerMiddleware();
    app.use(middleware.use.bind(middleware));
    app.useGlobalInterceptors(
      new ExceptionInterceptor(),
      new HttpResponseInterceptor(),
    );
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('BFF').setVersion('1.0').build(),
    );
    SwaggerModule.setup('api/docs', app, document);
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  }, 30000);

  afterAll(async () => {
    await app?.close();
    userClient?.close();
    auditClient?.close();
    await userApp?.close();
    jest.restoreAllMocks();

    if (previousAccessKey === undefined) {
      delete process.env['AC_TOKEN_KEY'];
    } else {
      process.env['AC_TOKEN_KEY'] = previousAccessKey;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    entries.clear();
    administrator.permissions = Object.values(PERMISSION);
    storedRoles.clear();
    storedRoles.set(administrator.id, administrator);
    storedRoles.set(clientRole.id, clientRole);
    fixture.roles = [administrator];
    delete fixture.lockedAt;
    delete fixture.accessVersion;
  });

  it('requires login and the audit API permission to read audit events', async () => {
    const response = await fetch(`${baseUrl}/api/audit/events`, {
      headers: { Connection: 'close' },
    });
    expect(response.status).toBe(401);

    administrator.permissions = [PERMISSION.UI_DASHBOARD_AUDIT_LOGS];
    expect((await getProtected('audit/events')).status).toBe(403);
    expect(listAuditEvents).not.toHaveBeenCalled();
  });

  it('validates and forwards supported audit filters and returns only display fields', async () => {
    administrator.permissions = [PERMISSION.AUDIT_GET_ALL];

    for (const query of [
      'limit=101',
      'action=user.delete',
      'from=invalid',
      'page=0',
      'actions=user.delete',
      'page=1&sortBy=eventId',
      'page=1&sortBy=time&sortOrder=newest',
    ]) {
      const invalid = await getProtected(`audit/events?${query}`);
      expect(invalid.status).toBe(400);
    }

    expect(listAuditEvents).not.toHaveBeenCalled();

    const filters = {
      from: '2026-11-27T00:00:00.000Z',
      to: '2026-11-28T00:00:00.000Z',
      action: 'role.update',
      cursor: 'previous-page',
    };
    const query = new URLSearchParams({
      ...filters,
      limit: '20',
      actorUserId: 'ignored',
    });
    const response = await getProtected(`audit/events?${query}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = (await response.json()) as ResponseDto<unknown>;
    expect(body.data).toEqual({
      events: [
        {
          eventId: auditEvent.eventId,
          occurredAt: auditEvent.occurredAt,
          action: auditEvent.action,
          actor: auditEvent.actor,
          target: auditEvent.target,
          changes: auditEvent.changes,
        },
      ],
      nextCursor: 'next-page',
    });
    expect(listAuditEvents).toHaveBeenCalledWith(
      expect.objectContaining({ ...filters, limit: 20 }),
      body.processId,
    );
    expect(listAuditEvents.mock.calls[0][0]).not.toHaveProperty('actorUserId');
  });

  it('forwards audit pagination, filters and sorting and returns totals', async () => {
    administrator.permissions = [PERMISSION.AUDIT_GET_ALL];
    const actionCounts = [
      { action: 'role.update', count: 12 },
      { action: 'role.create', count: 4 },
    ];
    listAuditEvents.mockReturnValueOnce({
      events: [auditEvent],
      total: 12,
      actionCounts,
    });
    const params = new URLSearchParams({
      page: '2',
      limit: '10',
      search: 'Dieu hanh',
      actions: 'role.update',
      sortBy: 'target',
      sortOrder: 'desc',
      locale: 'en',
    });
    params.append('actions', 'user.lock');

    const response = await getProtected(`audit/events?${params}`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as ResponseDto<unknown>;
    expect(body.data).toMatchObject({ total: 12, actionCounts });
    expect(body.data).not.toHaveProperty('nextCursor');
    expect(listAuditEvents).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 2,
        limit: 10,
        search: 'Dieu hanh',
        actions: ['role.update', 'user.lock'],
        sort: { sortBy: 'target', sortOrder: 'desc', locale: 'en' },
      }),
      body.processId,
    );
  });

  it.each([
    ['GET', 'user/me'],
    ['POST', 'user'],
    ['PATCH', 'user/fixture-user/roles'],
    ['GET', 'role'],
    ['PUT', 'role/fixture-role'],
  ])('returns 401 for %s %s with an old bearer token', async (method, path) => {
    const response = await fetch(baseUrl + '/api/' + path, {
      method,
      headers: { Authorization: 'Bearer old-token', Connection: 'close' },
    });

    expect(response.status).toBe(401);
    expect(repository.getByUserId).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('keeps the retired authorizer login route unavailable', async () => {
    const response = await fetch(baseUrl + '/api/authorizer/login', {
      method: 'POST',
    });

    expect(response.status).toBe(404);
  });

  it('passes login, refresh and logout over gRPC and preserves the HTTP envelope', async () => {
    const response = await postAuth('login', loginInput);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      statusCode: 200,
      code: 'Success',
      data: tokenPair,
    });
    expect(authService.login).toHaveBeenCalledWith(loginInput);

    const refreshed = await postAuth('refresh', {
      refreshToken: tokenPair.refreshToken,
    });

    expect(refreshed.status).toBe(200);
    expect(refreshed.headers.get('cache-control')).toBe('no-store');
    expect(await refreshed.json()).toMatchObject({ data: refreshedPair });
    expect(authService.refreshSession).toHaveBeenCalledWith(
      tokenPair.refreshToken,
    );

    const loggedOut = await postAuth('logout', {
      refreshToken: refreshedPair.refreshToken,
    });

    expect(loggedOut.status).toBe(200);
    expect(loggedOut.headers.get('cache-control')).toBe('no-store');
    expect(await loggedOut.json()).toMatchObject({ data: { loggedOut: true } });
    expect(authService.logout).toHaveBeenCalledWith(refreshedPair.refreshToken);

    expect((await getProtected('role', refreshedPair.accessToken)).status).toBe(
      200,
    );
    expect(repository.getByUserId).toHaveBeenCalledTimes(1);
  });

  it('rejects unsigned refresh credentials before forwarding refresh or logout', async () => {
    const body = { refreshToken: 'a'.repeat(43) };
    expect((await postAuth('refresh', body)).status).toBe(400);
    expect((await postAuth('logout', body)).status).toBe(400);
    expect(authService.refreshSession).not.toHaveBeenCalled();
    expect(authService.logout).not.toHaveBeenCalled();
  });

  it('keeps access and refresh JWTs scoped to their own uses', async () => {
    const protectedResponse = await getProtected(
      'user/me',
      tokenPair.refreshToken,
    );
    const refreshResponse = await postAuth('refresh', {
      refreshToken: tokenPair.accessToken,
    });

    expect(protectedResponse.status).toBe(401);
    expect(repository.getByUserId).not.toHaveBeenCalled();
    expect(refreshResponse.status).toBe(401);
    expect(authService.refreshSession).toHaveBeenCalledWith(
      tokenPair.accessToken,
    );
  });

  it('keeps failed credentials indistinguishable and rejects invalid login input before gRPC', async () => {
    const invalidInput = await postAuth('login', { ...loginInput, email: '' });

    expect(invalidInput.status).toBe(400);
    expect(authService.login).not.toHaveBeenCalled();

    const unknownEmail = await postAuth('login', {
      ...loginInput,
      email: 'unknown@example.com',
    });
    const wrongPassword = await postAuth('login', {
      ...loginInput,
      password: 'a different password used by the test fixture',
    });
    const first = await unknownEmail.json();
    const second = await wrongPassword.json();

    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.status).toBe(401);
    const expected = { message: CODE_ERROR.INVALID_CREDENTIALS };
    expect(first).toMatchObject(expected);
    expect(second).toMatchObject(expected);
  });

  it.each([
    [
      new Error('Internal driver details'),
      500,
      CODE_ERROR.INTERNAL_SERVER_ERROR,
    ],
    [new ForbiddenException(CODE_ERROR.FORBIDDEN), 403, CODE_ERROR.FORBIDDEN],
  ] as const)(
    'maps Identity login errors through gRPC and HTTP (%p)',
    async (error, status, message) => {
      authService.login.mockRejectedValueOnce(error);

      const response = await postAuth('login', loginInput);

      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({
        statusCode: status,
        message,
      });
    },
  );

  it('reuses cached grants and applies role edits to an existing JWT on the next request', async () => {
    const role = await roleRepository.create({
      name: 'operator',
      description: 'Operations',
      permissions: Object.values(PERMISSION),
    });
    fixture.roles = [role];

    expect((await getProtected('role')).status).toBe(200);
    expect((await getProtected('role')).status).toBe(200);
    expect(repository.getByUserId).toHaveBeenCalledTimes(1);
    expect(roleRepository.getById).toHaveBeenCalledTimes(1);

    await requestGrpcData(users.updateRole, {
      id: role.id,
      name: role.name,
      description: role.description,
      permissions: [],
      ...auditActor,
    });
    roleRepository.getById.mockClear();

    expect((await getProtected('role')).status).toBe(403);
    const legacyToken = issueAccessToken({
      roleId: undefined,
      permissions: [PERMISSION.ROLE_GET_ALL],
    });
    expect((await getProtected('role', legacyToken)).status).toBe(403);
    expect(roleRepository.getById).toHaveBeenCalledTimes(1);
    expect(repository.getByUserId).toHaveBeenCalledTimes(1);

    const me = await getProtected('user/me');

    expect(me.status).toBe(200);
    expect(me.headers.get('cache-control')).toBe('no-store');
    const { data } = (await me.json()) as ResponseDto<unknown>;
    expect(data).toEqual({
      user: {
        userId: fixture.userId,
        firstName: fixture.firstName,
        lastName: fixture.lastName,
        email: fixture.email,
        phoneNumber: '+84 901 234 567',
        roles: [{ id: role.id, name: role.name }],
      },
      permissions: [],
    });
    expect(repository.getByUserId).toHaveBeenCalledTimes(2);
  });

  it('returns flat internal profiles and enforces read and invite permissions independently', async () => {
    const list = await getProtected('user/internal');
    expect(list.status).toBe(200);
    expect(list.headers.get('cache-control')).toBe('no-store');
    await expect(list.json()).resolves.toMatchObject({ data: [internalUser] });

    const invite = (body: object) =>
      fetch(`${baseUrl}/api/user/internal`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenPair.accessToken}`,
          'Content-Type': 'application/json',
          Connection: 'close',
        },
        body: JSON.stringify(body),
      });
    const body = {
      firstName: ' Internal ',
      lastName: internalUser.lastName,
      email: internalUser.email,
      roles: [internalUser.role.id],
      locale: 'vi',
    };

    expect((await invite({ ...body, roles: [] })).status).toBe(400);
    const invited = await invite(body);
    expect(invited.status).toBe(201);
    await expect(invited.json()).resolves.toMatchObject({
      data: { user: internalUser, invitationDelivery: 'unconfirmed' },
    });

    await cache.change(cache.roleKey(administrator.id), async () => {
      administrator.permissions = [
        PERMISSION.USER_GET_ALL,
        PERMISSION.USER_CREATE,
      ];
    });
    expect((await invite(body)).status).toBe(403);
    expect((await getProtected('user/internal')).status).toBe(200);
  });

  it('reads and updates the signed-in internal profile without account management permissions', async () => {
    administrator.permissions = [];

    const path = 'user/internal/me/profile';
    const profile = await getProtected(path);
    expect(profile.status).toBe(200);
    await expect(profile.json()).resolves.toMatchObject({
      data: { userId: fixture.userId },
    });

    const response = await fetch(`${baseUrl}/api/${path}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${tokenPair.accessToken}`,
        'Content-Type': 'application/json',
        Connection: 'close',
      },
      body: JSON.stringify({
        address: 'Test',
        avatarMediaId: 'd2d51882-1ff6-4388-a6af-86e171000001',
      }),
    });

    expect(response.status).toBe(200);
    expect(updateAccountProfile.mock.lastCall?.[0]).toEqual({
      userId: fixture.userId,
      actorUserId: fixture.userId,
      address: 'Test',
      avatarMediaId: 'd2d51882-1ff6-4388-a6af-86e171000001',
    });
  });

  it.each(['internal', 'customers'])(
    'preserves omitted and cleared profile fields over HTTP and gRPC for %s',
    async (group) => {
      const patch = (body: object) =>
        fetch(`${baseUrl}/api/user/${group}/${internalUser.userId}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${tokenPair.accessToken}`,
            'Content-Type': 'application/json',
            Connection: 'close',
          },
          body: JSON.stringify(body),
        });
      const fields = {
        birthDate: '2000-02-29',
        phoneNumber: '+84 901 234 567',
        address: 'Cần Thơ',
      };
      const response = await patch(fields);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ data: fields });
      expect((await patch({ phoneNumber: '' })).status).toBe(200);
      expect(updateAccountProfile.mock.lastCall?.[0]).toEqual({
        userId: internalUser.userId,
        actorUserId: fixture.userId,
        phoneNumber: '',
      });
      expect((await patch({ firstName: 'An' })).status).toBe(200);
      expect(updateAccountProfile.mock.lastCall?.[0]).toEqual({
        userId: internalUser.userId,
        actorUserId: fixture.userId,
        firstName: 'An',
      });
      expect((await patch({ birthDate: null })).status).toBe(400);

      if (group === 'internal') {
        const avatarMediaId = 'd2d51882-1ff6-4388-a6af-86e171000001';
        expect((await patch({ avatarMediaId })).status).toBe(200);
        expect(updateAccountProfile.mock.lastCall?.[0]).toEqual({
          userId: internalUser.userId,
          actorUserId: fixture.userId,
          avatarMediaId,
        });
        expect((await patch({ avatarMediaId: '' })).status).toBe(200);
        expect(updateAccountProfile.mock.lastCall?.[0]).toEqual({
          userId: internalUser.userId,
          actorUserId: fixture.userId,
          avatarMediaId: '',
        });
        expect((await patch({ avatarMediaId: 'invalid' })).status).toBe(400);

        await cache.change(cache.roleKey(administrator.id), async () => {
          administrator.permissions = [PERMISSION.USER_GET_BY_ID];
        });
        expect((await patch({ avatarMediaId })).status).toBe(403);
      }
    },
  );

  it('requires independent customer read access and forwards the paginated search', async () => {
    administrator.permissions = [PERMISSION.USER_GET_ALL];
    expect((await getProtected('user/customers')).status).toBe(403);

    await cache.change(cache.roleKey(administrator.id), async () => {
      administrator.permissions = [PERMISSION.CUSTOMER_GET_ALL];
    });

    expect((await getProtected('user/internal')).status).toBe(403);
    expect((await getProtected('user/customers?limit=51')).status).toBe(400);
    expect(repository.listCustomers).not.toHaveBeenCalled();

    const response = await getProtected(
      'user/customers?page=2&limit=20&search=An',
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { customers: [], total: 0 },
    });
    expect(repository.listCustomers).toHaveBeenCalledWith(
      2,
      20,
      'An',
      [],
      undefined,
    );
    expect(
      (
        await getProtected(
          'user/customers?status=locked&sortBy=name&sortOrder=desc&locale=vi',
        )
      ).status,
    ).toBe(200);
    expect(repository.listCustomers).toHaveBeenCalledWith(
      1,
      10,
      '',
      ['locked'],
      { field: 'name', direction: -1, locale: 'vi' },
    );
    expect((await getProtected('user/customers?status=staff')).status).toBe(
      400,
    );
  });

  it('validates and forwards internal account sorting options', async () => {
    for (const query of ['sortBy=members', 'sortOrder=invalid', 'locale=fr']) {
      const response = await getProtected(`user/internal?${query}`);
      expect(response.status).toBe(400);
    }

    expect(listInternalUsers).not.toHaveBeenCalled();

    const response = await getProtected(
      'user/internal?sortBy=role&sortOrder=desc&locale=en',
    );
    expect(response.status).toBe(200);
    expect(listInternalUsers).toHaveBeenCalledWith({
      actorUserId: fixture.userId,
      sort: { sortBy: 'role', sortOrder: 'desc', locale: 'en' },
    });
  });

  it('rejects access for a cached account when locked and rejects old tokens after unlocking', async () => {
    const previous = issueAccessToken();
    const accessVersion = 'fixture-access-version';
    expect((await getProtected('role', previous)).status).toBe(200);
    expect(entries.has(cache.userKey(fixture.userId))).toBe(true);

    await cache.change(cache.userKey(fixture.userId), async () => {
      fixture.lockedAt = new Date();
      fixture.accessVersion = accessVersion;
    });
    expect((await getProtected('role', previous)).status).toBe(401);
    expect(
      (await getProtected('role', issueAccessToken({ accessVersion }))).status,
    ).toBe(401);

    await cache.change(cache.userKey(fixture.userId), async () => {
      delete fixture.lockedAt;
    });

    expect((await getProtected('role', previous)).status).toBe(401);
    const me = await getProtected(
      'user/me',
      issueAccessToken({ accessVersion }),
    );
    expect(me.status).toBe(200);
    const profile = (await me.json()) as { data: { user: object } };
    expect(profile.data.user).not.toHaveProperty('accessVersion');
    expect(profile.data.user).not.toHaveProperty('lockedAt');
  });

  it('rejects a profile lookup whose ID does not match the signed profile ID', async () => {
    const token = issueAccessToken({
      profileId: new Types.ObjectId().toHexString(),
    });

    expect((await getProtected('user/me', token)).status).toBe(401);
    expect(repository.getByUserId).toHaveBeenCalledWith(fixture.userId, false);
  });

  it('rejects access claims with the expected audience signed using the refresh key', async () => {
    const token = issueAccessToken(
      { tokenUse: 'access' },
      { secret: refreshKey },
    );

    expect((await getProtected('user/me', token)).status).toBe(401);
    expect(repository.getByUserId).not.toHaveBeenCalled();
  });

  it('rejects expired, tampered or incorrectly scoped JWTs before calling Identity', async () => {
    const now = Math.floor(Date.now() / 1000);
    const [header, payload, signature] = tokenPair.accessToken.split('.');
    const altered = signature[0] === 'A' ? 'B' : 'A';
    const tampered = `${header}.${payload}.${altered}${signature.slice(1)}`;

    for (const token of [
      tampered,
      issueAccessToken({}, { algorithm: 'HS384' }),
      issueAccessToken({ iat: now - 60, exp: now - 1 }),
      issueAccessToken({ iat: now + 10 }),
      issueAccessToken({
        iat: now,
        exp: now + ACCESS_TOKEN_MAX_AGE_SECONDS + 1,
      }),
      issueAccessToken({ aud: REFRESH_TOKEN_AUDIENCE }),
      issueAccessToken({
        aud: [ACCESS_TOKEN_AUDIENCE, REFRESH_TOKEN_AUDIENCE],
      }),
      issueAccessToken({ iss: 'another-issuer' }),
      issueAccessToken({ tokenUse: REFRESH_TOKEN_USE }),
      issueAccessToken({ roleId: 0 }),
    ]) {
      expect((await getProtected('user/me', token)).status).toBe(401);
    }

    expect(repository.getByUserId).not.toHaveBeenCalled();
  });

  it('creates profiles with a local user ID and exactly one existing role', async () => {
    const input = {
      firstName: 'New',
      lastName: 'User',
      email: 'new@example.com',
      roles: [administrator.id],
    };

    for (const roles of [
      [],
      [new Types.ObjectId().toString()],
      [administrator.id, administrator.id],
    ]) {
      await expect(
        requestGrpcData(users.createUser, { ...input, roles, ...auditActor }),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        requestGrpcData(users.setUserRoles, {
          userId: fixture.userId,
          roles,
          ...auditActor,
        }),
      ).rejects.toMatchObject({ status: 400 });
    }

    expect(repository.create).not.toHaveBeenCalled();
    const response = await fetch(`${baseUrl}/api/user`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenPair.accessToken}`,
        'Content-Type': 'application/json',
        Connection: 'close',
      },
      body: JSON.stringify({ ...input, ...auditActor }),
    });

    expect(response.status).toBe(201);
    const body = (await response.json()) as ResponseDto<unknown>;
    expect(body.data).toBe('Created Successfully');
    expect(outbox.transact).toHaveBeenLastCalledWith(
      { actorUserId: fixture.userId, processId: body.processId },
      expect.any(Function),
    );
    expect(repository.create).toHaveBeenCalledWith(
      {
        ...input,
        roles: [administrator._id],
        userId: expect.stringMatching(/^[a-f0-9-]{36}$/),
      },
      mockSession,
    );
  });

  it('protects the actor and bootstrap administrator when assigning a role', async () => {
    const assignRole = (userId: string) =>
      fetch(`${baseUrl}/api/user/${userId}/roles`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${tokenPair.accessToken}`,
          'Content-Type': 'application/json',
          Connection: 'close',
        },
        body: JSON.stringify({ roles: [clientRole.id] }),
      });
    const bootstrapUserId = 'bootstrap-admin';

    expect((await assignRole(fixture.userId)).status).toBe(403);
    repository.getAccessTarget.mockResolvedValueOnce({
      userId: bootstrapUserId,
      initialAdministrator: true,
    });
    expect((await assignRole(bootstrapUserId)).status).toBe(403);
    expect(repository.setRoles).not.toHaveBeenCalled();

    const userId = 'another-user';
    repository.getAccessTarget.mockResolvedValueOnce({ userId });
    repository.setRoles.mockResolvedValueOnce({
      ...fixture,
      userId,
      roles: [clientRole],
    });
    const response = await assignRole(userId);

    expect(response.status).toBe(200);
    expect(repository.setRoles).toHaveBeenCalledWith(
      userId,
      [clientRole._id],
      mockSession,
    );
    await expect(response.json()).resolves.toMatchObject({
      data: { userId, roles: [{ id: clientRole.id }] },
    });
  });

  it('creates, reads, updates and deletes roles while protecting assigned roles', async () => {
    const input = {
      name: 'operator',
      description: 'Operations',
      permissions: [PERMISSION.USER_CREATE],
    };
    const created = await requestGrpcData(users.createRole, {
      ...input,
      ...auditActor,
    });

    if (!created.role) {
      throw new Error('Missing created role');
    }

    const { id } = created.role;
    expect((await getProtected('role')).status).toBe(200);

    await expect(
      requestGrpcData(users.createRole, { ...input, ...auditActor }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      requestGrpcData(users.createRole, {
        ...input,
        permissions: ['invalid'],
        ...auditActor,
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(requestGrpcData(users.listRoles, {})).resolves.toMatchObject({
      roles: expect.arrayContaining([{ ...created.role, memberCount: 0 }]),
    });
    await expect(requestGrpcData(users.getRole, { id })).resolves.toEqual(
      created,
    );
    await expect(
      requestGrpcData(users.updateRole, {
        ...input,
        id,
        permissions: [],
        ...auditActor,
      }),
    ).resolves.toMatchObject({ role: { id, permissions: [] } });
    await expect(
      requestGrpcData(users.setUserRoles, {
        userId: fixture.userId,
        roles: [id],
        ...auditActor,
      }),
    ).resolves.toMatchObject({
      user: { roles: [expect.objectContaining({ id })] },
    });
    expect((await getProtected('role')).status).toBe(403);
    await expect(
      requestGrpcData(users.deleteRole, { id, ...auditActor }),
    ).rejects.toMatchObject({ status: 409 });
    await requestGrpcData(users.setUserRoles, {
      userId: fixture.userId,
      roles: [administrator.id],
      ...auditActor,
    });
    expect((await getProtected('role')).status).toBe(200);
    await requestGrpcData(users.deleteRole, { id, ...auditActor });
    await expect(requestGrpcData(users.getRole, { id })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('merges concurrent partial role edits and retains shared read permissions', async () => {
    const { id } = await roleRepository.create({
      name: 'operator',
      description: 'Operations',
      permissions: [
        PERMISSION.UI_DASHBOARD_ROLES,
        PERMISSION.ROLE_GET_ALL,
        PERMISSION.ROLE_GET_BY_ID,
        PERMISSION.USER_CREATE,
      ],
    });
    const responses = await Promise.all([
      writeRole('PATCH', id, {
        revokePermissions: [PERMISSION.UI_DASHBOARD_ROLES],
      }),
      writeRole('PATCH', id, {
        grantPermissions: [PERMISSION.USER_ASSIGN_ROLES],
      }),
      writeRole('PATCH', id, { displayNameEn: '  Operations team  ' }),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ data: { id } });
    }

    const { role } = await requestGrpcData(users.getRole, { id });
    expect(role?.displayNameEn).toBe('Operations team');
    expect(new Set(role?.permissions)).toEqual(
      new Set([
        PERMISSION.ROLE_GET_ALL,
        PERMISSION.USER_CREATE,
        PERMISSION.USER_ASSIGN_ROLES,
      ]),
    );

    for (const invalid of [
      { displayNameEn: null },
      { grantPermissions: ['invalid'] },
      {
        grantPermissions: [PERMISSION.USER_UPDATE],
        revokePermissions: [PERMISSION.USER_UPDATE],
      },
    ]) {
      expect((await writeRole('PATCH', id, invalid)).status).toBe(400);
    }

    roleRepository.update.mockResolvedValueOnce(null);
    const conflict = await writeRole('PATCH', id, {
      grantPermissions: [PERMISSION.USER_UPDATE],
    });

    expect(conflict.status).toBe(409);
    await expect(conflict.json()).resolves.toMatchObject({
      message: CODE_ERROR.ROLE_PERMISSIONS_CHANGED,
    });
  });

  it('returns role lists in the requested localized or numeric order', async () => {
    const operator = await roleRepository.create({
      name: 'operator',
      displayName: 'Operations',
      displayNameVi: 'Điều hành',
      displayNameEn: 'Operations',
      description: '',
      permissions: [PERMISSION.UI_DASHBOARD_TOURS],
    });

    for (const [path, roles] of [
      ['role', [administrator, clientRole, operator]],
      ['role?sortBy=name', [operator, clientRole, administrator]],
      ['role?sortBy=name&locale=en', [administrator, clientRole, operator]],
      [
        'role?sortBy=scope&sortOrder=desc',
        [administrator, operator, clientRole],
      ],
    ] as const) {
      const response = await getProtected(path);
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        data: roles.map(({ id }) => ({ id })),
      });
    }

    const byMembers = await getProtected('role?sortBy=members&sortOrder=desc');
    expect(byMembers.status).toBe(200);
    await expect(byMembers.json()).resolves.toMatchObject({
      data: [
        { id: administrator.id, memberCount: 1 },
        { memberCount: 0 },
        { memberCount: 0 },
      ],
    });

    const invalid = await getProtected('role?sortBy=email');
    expect(invalid.status).toBe(400);
  });

  it('round-trips localized role names and returns member counts only for role reads', async () => {
    const input = { name: 'operator', description: '', permissions: [] };

    for (const invalidName of [
      { displayName: null },
      { displayNameVi: ' ' },
      { displayNameEn: 'x'.repeat(101) },
    ]) {
      const invalid = await writeRole('POST', undefined, {
        ...input,
        ...invalidName,
      });

      expect(invalid.status).toBe(400);
    }

    const created = await writeRole('POST', undefined, {
      ...input,
      ...auditActor,
      displayNameVi: '  Điều hành  ',
      displayNameEn: '  Operations  ',
    });
    expect(created.status).toBe(201);
    const { data: role, processId } = (await created.json()) as {
      data: { id: string };
      processId: string;
    };
    expect(outbox.transact).toHaveBeenLastCalledWith(
      { actorUserId: fixture.userId, processId },
      expect.any(Function),
    );
    expect(role).toMatchObject({
      displayName: 'Điều hành',
      displayNameVi: 'Điều hành',
      displayNameEn: 'Operations',
    });
    expect(role).not.toHaveProperty('memberCount');
    expect(role).not.toHaveProperty('_displayNameVi');

    const updated = await writeRole('PUT', role.id, {
      ...input,
      description: 'Operations',
      displayNameEn: '  Tour operations  ',
    });
    expect(updated.status).toBe(200);
    await expect(updated.json()).resolves.toMatchObject({
      data: {
        id: role.id,
        description: 'Operations',
        displayName: 'Điều hành',
        displayNameVi: 'Điều hành',
        displayNameEn: 'Tour operations',
      },
    });
    expect(roleRepository.update).toHaveBeenCalledWith(
      role.id,
      {
        ...input,
        description: 'Operations',
        displayNameEn: 'Tour operations',
      },
      undefined,
      mockSession,
    );

    const me = await getProtected('user/me');

    expect(me.status).toBe(200);
    const { data: profile } = (await me.json()) as ResponseDto<unknown>;
    expect(profile).toEqual({
      user: {
        userId: fixture.userId,
        firstName: fixture.firstName,
        lastName: fixture.lastName,
        email: fixture.email,
        phoneNumber: '+84 901 234 567',
        roles: [{ id: administrator.id, name: administrator.name }],
      },
      permissions: administrator.permissions,
    });
    expect(roleRepository.getMemberCounts).not.toHaveBeenCalled();

    const list = await getProtected('role');
    expect(list.status).toBe(200);
    await expect(list.json()).resolves.toMatchObject({
      data: expect.arrayContaining([
        expect.objectContaining({ id: administrator.id, memberCount: 1 }),
        expect.objectContaining({ id: clientRole.id, memberCount: 0 }),
        expect.objectContaining({
          id: role.id,
          memberCount: 0,
          displayNameVi: 'Điều hành',
          displayNameEn: 'Tour operations',
        }),
      ]),
    });
    expect(roleRepository.getMemberCounts).toHaveBeenCalledTimes(1);

    const detail = await getProtected(`role/${role.id}`);
    expect(detail.status).toBe(200);
    const { data } = (await detail.json()) as { data: object };
    expect(data).toMatchObject({
      id: role.id,
      memberCount: 0,
      displayNameVi: 'Điều hành',
      displayNameEn: 'Tour operations',
    });
    expect(data).not.toHaveProperty('_memberCount');
    expect(roleRepository.getMemberCounts).toHaveBeenLastCalledWith([
      new Types.ObjectId(role.id),
    ]);
  });

  it('rejects editing or deleting built-in roles and assigning their codes to custom roles', async () => {
    const custom = await roleRepository.create({
      name: 'operator',
      description: 'Operations',
      permissions: [],
    });
    const input = { name: 'renamed', description: '', permissions: [] };

    for (const builtIn of [administrator, clientRole]) {
      const update = await writeRole('PUT', builtIn.id, input);
      const deletion = await writeRole('DELETE', builtIn.id);

      for (const response of [update, deletion]) {
        expect(response.status).toBe(403);
        await expect(response.json()).resolves.toMatchObject({
          message: CODE_ERROR.ROLE_SYSTEM_PROTECTED,
        });
      }

      const reserved = { ...input, name: builtIn.name };
      const create = await writeRole('POST', undefined, reserved);
      const rename = await writeRole('PUT', custom.id, reserved);

      for (const response of [create, rename]) {
        expect(response.status).toBe(409);
        await expect(response.json()).resolves.toMatchObject({
          message: CODE_ERROR.ROLE_NAME_RESERVED,
        });
      }
    }

    expect(roleRepository.update).not.toHaveBeenCalled();
    expect(roleRepository.delete).not.toHaveBeenCalled();
  });

  it('keeps a missing lookup optional instead of fabricating an empty user', async () => {
    const result = await requestGrpcData(users.getUserById, {
      userId: 'missing',
    });

    expect(result.user).toBeFalsy();
  });

  it('waits for a concurrent role assignment before deciding whether to delete the role', async () => {
    const role = await roleRepository.create({
      name: 'concurrent-assignment',
      description: '',
      permissions: [],
    });
    const setRoles = repository.setRoles.getMockImplementation();

    if (!setRoles) {
      throw new Error('Missing role assignment fixture');
    }

    let completeAssignment!: () => void;
    const pendingAssignment = new Promise<void>((resolve) => {
      completeAssignment = resolve;
    });
    const assignmentStarted = new Promise<void>((resolve) => {
      repository.setRoles.mockImplementationOnce(async (userId, roles) => {
        resolve();
        await pendingAssignment;

        return setRoles(userId, roles);
      });
    });

    const assignment = userApp
      .get(UserService)
      .setRoles(fixture.userId, [role.id], {
        ...auditActor,
        processId: 'assignment',
      });
    await assignmentStarted;
    const deletion = expect(
      userApp
        .get(RoleService)
        .delete(role.id, { ...auditActor, processId: 'deletion' }),
    ).rejects.toBeInstanceOf(ConflictException);
    completeAssignment();

    await Promise.all([assignment, deletion]);
    expect(roleRepository.delete).not.toHaveBeenCalled();
    expect(fixture.roles).toEqual([role]);
  });

  it('keeps Swagger HTTP routes and DTO metadata', async () => {
    const response = await fetch(`${baseUrl}/api/docs-json`, {
      headers: { Connection: 'close' },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      paths: {
        '/api/user': { post: expect.any(Object) },
      },
      components: {
        schemas: {
          CreateUserRequestDto: {
            required: expect.arrayContaining([
              'firstName',
              'lastName',
              'email',
              'roles',
            ]),
          },
        },
      },
    });
  });
});
