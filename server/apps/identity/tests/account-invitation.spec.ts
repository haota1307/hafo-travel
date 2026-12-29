import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { verifyPassword } from '@common/utils/password.util';

import type { AuditOutboxService } from '@identity/audit-outbox/services/audit-outbox.service';
import type { AccountRepository } from '@identity/auth/repositories/account.repository';
import { AccountService } from '@identity/auth/services/account.service';
import type { AuthService } from '@identity/auth/services/auth.service';
import { EmailActionTokenService } from '@identity/email-outbox/services/email-action-token.service';
import type { EmailOutboxService } from '@identity/email-outbox/services/email-outbox.service';
import type { NotificationOutboxRepository } from '@identity/notification-outbox/repositories/notification-outbox.repository';
import type { RoleService } from '@identity/role/services/role.service';
import type { AccountInvitationService } from '@identity/user/services/account-invitation.service';
import type { UserService } from '@identity/user/services/user.service';

describe('legacy invitation links', () => {
  const userId = 'user-invitation';
  const version = 'pending-invitation-version';
  const password = 'invitation password test fixture';
  const invitations = {
    acceptInvitation: jest.fn<
      Promise<boolean>,
      Parameters<AccountInvitationService['acceptInvitation']>
    >(),
  };
  const configuration = new ConfigService({
    AUTH_CONFIG: { RF_TOKEN_KEY: 'invitation-credential-for-tests' },
  });
  const tokens = new EmailActionTokenService(new JwtService(), configuration);
  const service = new AccountService(
    {} as AccountRepository,
    {} as UserService,
    invitations as unknown as AccountInvitationService,
    {} as AuthService,
    tokens,
    {} as RoleService,
    configuration,
    {} as EmailOutboxService,
    {} as AuditOutboxService,
    {} as NotificationOutboxRepository,
  );

  afterEach(() => {
    jest.useRealTimers();
  });

  it('accepts a purpose-bound legacy invitation during its original lifetime', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick'] });
    invitations.acceptInvitation
      .mockResolvedValueOnce(true)
      .mockResolvedValue(false);
    const token = await tokens.issue('accept-invitation', userId, {
      version,
      customer: true,
    });

    await expect(
      service.resetPassword({ token, password }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.acceptInvitation({ token, password }),
    ).resolves.toEqual({});
    const [id, issuedVersion, hash, audience] =
      invitations.acceptInvitation.mock.calls[0];

    expect(id).toBe(userId);
    expect(issuedVersion).toBe(version);
    expect(audience).toBe('customer');
    await expect(verifyPassword(password, hash)).resolves.toBe(true);
    await expect(
      service.acceptInvitation({ token, password }),
    ).rejects.toBeInstanceOf(BadRequestException);
    jest.advanceTimersByTime(30 * 60 * 1000 + 1000);
    await expect(
      service.acceptInvitation({ token, password }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(invitations.acceptInvitation).toHaveBeenCalledTimes(2);
  });
});
