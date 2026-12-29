import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import { LoginTicket, OAuth2Client } from 'google-auth-library';
import { Types } from 'mongoose';

import { AuditOutboxService } from '@identity/audit-outbox/services/audit-outbox.service';
import { AccountRepository } from '@identity/auth/repositories/account.repository';
import { AccountService } from '@identity/auth/services/account.service';
import { AuthService } from '@identity/auth/services/auth.service';
import { EmailActionTokenService } from '@identity/email-outbox/services/email-action-token.service';
import { EmailOutboxService } from '@identity/email-outbox/services/email-outbox.service';
import { NotificationOutboxRepository } from '@identity/notification-outbox/repositories/notification-outbox.repository';
import { RoleService } from '@identity/role/services/role.service';
import { AccountInvitationService } from '@identity/user/services/account-invitation.service';
import { UserService } from '@identity/user/services/user.service';

describe('Google sign-in', () => {
  const session = {};
  const accounts = {
    byGoogleSubject: jest.fn(),
    existingEmail: jest.fn(),
    linkRegisteredAccount: jest.fn(),
    create: jest.fn(),
  };
  const startSession = jest.fn();
  const enqueue = jest.fn();
  const clientRoleId = new Types.ObjectId();
  const registered = { userId: 'existing', roles: [{ name: 'client' }] };
  const profile = {
    iss: 'https://accounts.google.com',
    aud: 'web-client',
    sub: 'google-user',
    email: 'Guest@gmail.com',
    email_verified: true,
    iat: 1,
    exp: 2,
  };
  let module: TestingModule;
  let service: AccountService;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        AccountService,
        {
          provide: AuditOutboxService,
          useValue: {
            transaction: (write: (transaction: object) => Promise<unknown>) =>
              write(session),
            record: async () => undefined,
          },
        },
        EmailActionTokenService,
        { provide: AccountRepository, useValue: accounts },
        { provide: AuthService, useValue: { startSession } },
        { provide: EmailOutboxService, useValue: { enqueue } },
        {
          provide: NotificationOutboxRepository,
          useValue: { enqueue: jest.fn() },
        },
        { provide: AccountInvitationService, useValue: {} },
        { provide: UserService, useValue: {} },
        {
          provide: RoleService,
          useValue: {
            withClientRoleAssignment: (
              assign: (roles: [Types.ObjectId]) => Promise<unknown>,
            ) => assign([clientRoleId]),
          },
        },
        {
          provide: JwtService,
          useValue: { signAsync: async () => 'confirmation' },
        },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: () => ({
              GOOGLE_CLIENT_ID: profile.aud,
              RF_TOKEN_KEY: 'fixture',
            }),
          },
        },
      ],
    }).compile();
    service = module.get(AccountService);
  });

  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .spyOn(OAuth2Client.prototype, 'verifyIdToken')
      .mockImplementation(async () => new LoginTicket(undefined, profile));
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await module.close();
  });

  function login() {
    return service.googleLogin({ credential: 'verified-by-test-double' }, {});
  }

  it('links the verified password account and starts its existing profile session', async () => {
    accounts.existingEmail.mockResolvedValue(true);
    accounts.linkRegisteredAccount.mockResolvedValue(registered);
    await login();

    expect(accounts.linkRegisteredAccount).toHaveBeenCalledWith(
      'guest@gmail.com',
      profile.sub,
      session,
    );
    expect(accounts.create).not.toHaveBeenCalled();
    expect(startSession).toHaveBeenCalledWith(
      registered,
      expect.any(Number),
      undefined,
    );
  });

  it('uses the complete Google name for new clients and the subject on later logins', async () => {
    jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockImplementation(
      async () =>
        new LoginTicket(undefined, {
          ...profile,
          name: ' Nguyễn An ',
          given_name: 'An',
          family_name: 'Nguyễn',
        }),
    );
    accounts.create.mockResolvedValue(registered);
    await login();
    accounts.byGoogleSubject.mockResolvedValue(registered);
    await login();

    expect(accounts.create).toHaveBeenCalledTimes(1);
    expect(accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'guest@gmail.com',
        googleSubject: profile.sub,
        fullName: 'Nguyễn An',
        roles: [clientRoleId],
        emailVerifiedAt: expect.any(Date),
      }),
      session,
    );
    expect(accounts.linkRegisteredAccount).not.toHaveBeenCalled();
    expect(startSession).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ name: ' ', given_name: ' An ', family_name: ' Nguyễn ' }, 'An Nguyễn'],
    [{}, 'guest'],
  ])(
    'uses the available name fields for a new Google profile',
    async (names, fullName) => {
      jest
        .spyOn(OAuth2Client.prototype, 'verifyIdToken')
        .mockImplementation(
          async () => new LoginTicket(undefined, { ...profile, ...names }),
        );
      accounts.create.mockResolvedValue(registered);

      await login();

      expect(accounts.create).toHaveBeenCalledWith(
        expect.objectContaining({ fullName }),
        session,
      );
    },
  );

  it('keeps an ineligible or already linked account intact', async () => {
    accounts.existingEmail.mockResolvedValue(true);
    accounts.linkRegisteredAccount.mockResolvedValue(null);
    await expect(login()).rejects.toBeInstanceOf(ConflictException);
    expect(startSession).not.toHaveBeenCalled();
    expect(accounts.create).not.toHaveBeenCalled();
  });

  it('checks third-party email ownership before linking or creating', async () => {
    jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockImplementation(
      async () =>
        new LoginTicket(undefined, {
          ...profile,
          email: 'guest@example.org',
        }),
    );
    await expect(login()).rejects.toBeInstanceOf(ForbiddenException);
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(accounts.linkRegisteredAccount).not.toHaveBeenCalled();
    expect(accounts.create).not.toHaveBeenCalled();
    expect(startSession).not.toHaveBeenCalled();
  });
});
