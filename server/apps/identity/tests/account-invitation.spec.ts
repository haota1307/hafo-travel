import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type { InternalUser } from '@common/interfaces/grpc/identity/v1/identity';
import { verifyPassword } from '@common/utils/password.util';

import type { AccountRepository } from '@identity/auth/repositories/account.repository';
import type { AccountEmailService } from '@identity/auth/services/account-email.service';
import { AccountService } from '@identity/auth/services/account.service';
import type { AuthService } from '@identity/auth/services/auth.service';
import { EmailActionTokenService } from '@identity/auth/services/email-action-token.service';
import type { RoleService } from '@identity/role/services/role.service';
import type { ManagedAccountService } from '@identity/user/services/managed-account.service';
import type { UserService } from '@identity/user/services/user.service';

describe('internal account invitations', () => {
  const password = 'invitation password test fixture';
  const invitationVersion = 'pending-invitation-version';
  const context = { processId: 'process-invitation' };
  const user = {
    userId: 'user-invitation',
    firstName: 'Invitation',
    lastName: 'User',
    email: 'invited@example.test',
    role: { id: 'role-id', name: 'operations' },
    status: 'pending',
    accessProtected: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  } satisfies InternalUser;
  const create = {
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    roles: [user.role.id],
    actorUserId: 'actor-user',
    locale: 'vi',
  };
  const target = {
    userId: user.userId,
    actorUserId: create.actorUserId,
    locale: 'en',
  };
  const accounts = {} as AccountRepository;
  const users = {} as UserService;
  const sessions = {} as AuthService;
  const roles = {} as RoleService;
  const managedAccounts = {
    createInvitation: jest.fn().mockResolvedValue({ user, invitationVersion }),
    prepareInvitation: jest.fn().mockResolvedValue({ user, invitationVersion }),
    acceptInvitation: jest.fn<Promise<boolean>, [string, string, string]>(),
  };
  const send = jest.fn<
    Promise<void>,
    Parameters<AccountEmailService['send']>
  >();
  const mail = { send } as unknown as AccountEmailService;
  const configuration = new ConfigService({
    AUTH_CONFIG: { RF_TOKEN_KEY: 'invitation-credential-for-tests' },
  });
  const service = new AccountService(
    accounts,
    users,
    managedAccounts as unknown as ManagedAccountService,
    sessions,
    mail,
    new EmailActionTokenService(new JwtService(), configuration),
    roles,
    configuration,
  );

  function sentToken() {
    const call = send.mock.lastCall;

    if (!call) {
      throw new Error('No invitation was sent');
    }

    return call[2];
  }

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick'] });
    jest.clearAllMocks();
    send.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns the saved profile when email delivery is unconfirmed and supports resend', async () => {
    send.mockRejectedValueOnce(new Error('Test notification timeout'));

    await expect(
      service.inviteAccount({ audience: 'internal', request: create }, context),
    ).resolves.toEqual({
      user,
      invitationDelivery: 'unconfirmed',
    });
    expect(managedAccounts.createInvitation).toHaveBeenCalledWith(
      { audience: 'internal', request: create },
      context.processId,
    );
    await expect(
      service.resendAccountInvitation(target, context),
    ).resolves.toEqual({
      user,
      invitationDelivery: 'sent',
    });
    expect(managedAccounts.prepareInvitation).toHaveBeenCalledWith(
      target,
      'internal',
    );
    expect(send).toHaveBeenLastCalledWith(
      'accept-invitation',
      user.email,
      sentToken(),
      'en',
      context,
    );
  });

  it('binds the customer activation link to the customer role', async () => {
    managedAccounts.createInvitation.mockResolvedValueOnce({
      user: { ...user, role: { ...user.role, name: 'client' } },
      invitationVersion,
    });
    managedAccounts.acceptInvitation.mockResolvedValueOnce(true);
    await service.inviteAccount(
      {
        audience: 'customer',
        request: {
          firstName: create.firstName,
          lastName: create.lastName,
          email: create.email,
          actorUserId: create.actorUserId,
          locale: create.locale,
        },
      },
      context,
    );

    await service.acceptInvitation({ token: sentToken(), password });

    expect(managedAccounts.acceptInvitation).toHaveBeenCalledWith(
      user.userId,
      invitationVersion,
      expect.any(String),
      'customer',
    );
  });

  it('accepts a purpose-bound invitation once, sends a password hash, and rejects an expired link', async () => {
    managedAccounts.acceptInvitation
      .mockResolvedValueOnce(true)
      .mockResolvedValue(false);
    await service.inviteAccount(
      { audience: 'internal', request: create },
      context,
    );
    const token = sentToken();

    await expect(
      service.resetPassword({ token, password }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.acceptInvitation({ token, password }),
    ).resolves.toEqual({});
    const [id, version, hash] = managedAccounts.acceptInvitation.mock.calls[0];

    expect(id).toBe(user.userId);
    expect(version).toBe(invitationVersion);
    await expect(verifyPassword(password, hash)).resolves.toBe(true);
    await expect(
      service.acceptInvitation({ token, password }),
    ).rejects.toBeInstanceOf(BadRequestException);
    jest.advanceTimersByTime(30 * 60 * 1000 + 1000);
    await expect(
      service.acceptInvitation({ token, password }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(managedAccounts.acceptInvitation).toHaveBeenCalledTimes(2);
  });
});
