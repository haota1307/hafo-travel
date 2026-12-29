import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isEmail } from 'class-validator';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import type { ClientSession } from 'mongoose';

import type {
  EmailActionRequest,
  GoogleLoginRequest,
  ResendInternalUserInvitationRequest,
  ResetPasswordRequest,
  VerifyEmailRequest,
} from '@common/interfaces/grpc/identity/v1/identity';
import type { UserWithRoles } from '@common/schemas/user.schema';
import {
  ACCOUNT_FULL_NAME_MAX_LENGTH,
  isAccountFullNameValid,
} from '@common/utils/account-name.util';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';
import {
  hashPassword,
  isProvisioningPasswordValid,
} from '@common/utils/password.util';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import {
  AuditOutboxService,
  auditMutation,
} from '@identity/audit-outbox/services/audit-outbox.service';
import {
  AccountRepository,
  type NewAccount,
} from '@identity/auth/repositories/account.repository';
import { AuthService } from '@identity/auth/services/auth.service';
import { EmailActionTokenService } from '@identity/email-outbox/services/email-action-token.service';
import type { AuthConfiguration } from '@identity/config/auth.configuration';
import { EmailOutboxService } from '@identity/email-outbox/services/email-outbox.service';
import { NotificationOutboxRepository } from '@identity/notification-outbox/repositories/notification-outbox.repository';
import { RoleService } from '@identity/role/services/role.service';
import {
  type AccountInvitation,
  AccountInvitationService,
} from '@identity/user/services/account-invitation.service';
import { UserService } from '@identity/user/services/user.service';
import type { AccountAudience } from '@identity/user/user-access';

@Injectable()
export class AccountService {
  private readonly google = new OAuth2Client();
  private readonly config: AuthConfiguration;

  constructor(
    private readonly accounts: AccountRepository,
    private readonly users: UserService,
    private readonly invitations: AccountInvitationService,
    private readonly sessions: AuthService,
    private readonly tokens: EmailActionTokenService,
    private readonly roles: RoleService,
    configuration: ConfigService,
    private readonly outbox: EmailOutboxService,
    private readonly audit: AuditOutboxService,
    private readonly notifications: NotificationOutboxRepository,
  ) {
    this.config = configuration.getOrThrow<AuthConfiguration>('AUTH_CONFIG');
  }

  async register(
    { email, locale }: EmailActionRequest,
    context: GrpcCallContext,
  ) {
    const address = email.trim().toLowerCase();

    if (!isEmail(address) || address.length > 254) {
      throw new BadRequestException('Invalid email');
    }
    if (await this.accounts.existingEmail(address)) {
      return {};
    }

    await this.outbox.enqueue({
      action: 'verify-email',
      subject: address,
      email: address,
      locale,
      processId: context.processId,
    });

    return {};
  }

  inviteAccount(invitation: AccountInvitation, context: GrpcCallContext) {
    return this.invitations.createInvitation(invitation, context.processId);
  }

  resendAccountInvitation(
    input: ResendInternalUserInvitationRequest,
    context: GrpcCallContext,
    audience: AccountAudience = 'internal',
  ) {
    return this.invitations.resendInvitation(
      input,
      context.processId,
      audience,
    );
  }

  async acceptInvitation(
    { token, password }: ResetPasswordRequest,
    processId?: string,
  ) {
    const { sub, version, customer, deliveryId } = await this.tokens.read(
      'accept-invitation',
      token,
    );

    if (!version || !isProvisioningPasswordValid(password)) {
      throw new BadRequestException('Invalid account details');
    }

    const passwordHash = await hashPassword(password);
    const accepted = await this.invitations.acceptInvitation(
      sub,
      version,
      passwordHash,
      customer ? 'customer' : 'internal',
      deliveryId,
      processId,
    );

    if (!accepted) {
      throw new BadRequestException('Invalid or used link');
    }

    return {};
  }

  async verifyEmail(
    { token, password, fullName }: VerifyEmailRequest,
    processId?: string,
  ) {
    const { sub: email, deliveryId } = await this.tokens.read(
      'verify-email',
      token,
    );
    const name = fullName?.trim() ?? '';

    if (
      !isProvisioningPasswordValid(password) ||
      !isAccountFullNameValid(name)
    ) {
      throw new BadRequestException('Invalid account details');
    }
    if (await this.accounts.existingEmail(email)) {
      throw new BadRequestException('Invalid or used link');
    }

    try {
      const data = {
        email,
        fullName: name,
        passwordHash: await hashPassword(password),
      };

      const create = async (session: ClientSession) => {
        const user = await this.createClientAccount(data, session);

        await this.audit.record(
          session,
          { type: 'guest' },
          processId,
          auditMutation(
            'registration.verify',
            { type: 'user', id: user.userId },
            deliveryId ? [{ name: 'requestId', after: deliveryId }] : [],
          ),
        );
      };

      if (deliveryId) {
        await this.outbox.redeem('verify-email', email, deliveryId, create);
      } else {
        await this.audit.transaction(create);
      }
    } catch (error) {
      if (isMongoDuplicateKeyError(error)) {
        throw new BadRequestException('Invalid or used link');
      }

      throw error;
    }

    return {};
  }

  async forgotPassword(
    { email, locale }: EmailActionRequest,
    context: GrpcCallContext,
  ) {
    const user = await this.users.getAuthProfileByEmail(email.trim());

    if (!user?.passwordHash || !user.userId || user.lockedAt) {
      return {};
    }

    await this.outbox.enqueue({
      action: 'reset-password',
      subject: user._id.toHexString(),
      email: user.email,
      claims: { version: user.credentialVersion },
      locale,
      processId: context.processId,
    });

    return {};
  }

  async resetPassword(
    { token, password }: ResetPasswordRequest,
    processId?: string,
  ) {
    const { sub, version, deliveryId } = await this.tokens.read(
      'reset-password',
      token,
    );

    if (!isProvisioningPasswordValid(password)) {
      throw new BadRequestException('Invalid password');
    }

    const passwordHash = await hashPassword(password);
    const replacePassword = async (session: ClientSession) => {
      const updated = await this.accounts.replacePassword(
        sub,
        version,
        passwordHash,
        session,
      );

      if (!updated) {
        throw new BadRequestException('Invalid or used link');
      }

      await this.audit.record(
        session,
        { type: 'guest' },
        processId,
        auditMutation('password.reset', { type: 'user', id: updated.userId }),
      );
      await this.notifyAccount(
        session,
        updated.userId,
        'PASSWORD_CHANGED',
        processId,
      );
    };

    if (deliveryId) {
      await this.outbox.redeem(
        'reset-password',
        sub,
        deliveryId,
        replacePassword,
      );
    } else {
      await this.audit.transaction(replacePassword);
    }

    return {};
  }

  private notifyAccount(
    session: ClientSession,
    userId: string,
    type: 'PASSWORD_CHANGED' | 'GOOGLE_LINKED',
    processId?: string,
  ) {
    return this.notifications.enqueue(
      session,
      {
        type,
        priority: 'NORMAL',
        occurredAt: new Date().toISOString(),
        occurrenceId: randomUUID(),
        recipientUserId: userId,
        target: { kind: 'ACCOUNT', id: userId },
        data: {},
      },
      processId,
    );
  }

  async googleLogin(
    { credential, emailToken, locale }: GoogleLoginRequest,
    context: GrpcCallContext,
  ) {
    const { profile, email, deliveryId } = await this.verifyGoogleProfile(
      credential,
      emailToken,
    );
    const lookupStartedAt = Date.now();

    const existing = deliveryId
      ? null
      : await this.accounts.byGoogleSubject(profile.sub);

    if (existing) {
      return this.sessions.startSession(
        existing,
        lookupStartedAt,
        context.processId,
      );
    }

    if (!emailToken && !email.endsWith('@gmail.com') && !profile.hd) {
      await this.outbox.enqueue({
        action: 'verify-google',
        subject: profile.sub,
        email,
        claims: { email },
        locale: locale || 'vi',
        processId: context.processId,
      });

      throw new ForbiddenException('GOOGLE_EMAIL_CONFIRMATION_REQUIRED');
    }

    const resolveAccount = (session: ClientSession) =>
      this.findOrLinkGoogleAccount(profile, email, session, context.processId);
    const save = () =>
      deliveryId
        ? this.outbox.redeem(
            'verify-google',
            profile.sub,
            deliveryId,
            resolveAccount,
          )
        : this.audit.transaction(resolveAccount);
    let user: UserWithRoles;

    try {
      user = await save();
    } catch (error) {
      if (!isMongoDuplicateKeyError(error)) {
        throw error;
      }

      user = await save();
    }

    return this.sessions.startSession(user, lookupStartedAt, context.processId);
  }

  private async verifyGoogleProfile(credential: string, emailToken?: string) {
    if (!this.config.GOOGLE_CLIENT_ID) {
      throw new ServiceUnavailableException('Google sign-in is not configured');
    }

    const ticket = await this.google
      .verifyIdToken({
        idToken: credential,
        audience: this.config.GOOGLE_CLIENT_ID,
      })
      .catch(() => {
        throw new UnauthorizedException('Invalid Google credential');
      });
    const profile = ticket.getPayload();

    if (
      !profile?.sub ||
      profile.email_verified !== true ||
      !profile.email ||
      !isEmail(profile.email)
    ) {
      throw new UnauthorizedException('Google email verification required');
    }

    const email = profile.email.toLowerCase();
    let deliveryId: string | undefined;

    if (emailToken) {
      const claims = await this.tokens.read('verify-google', emailToken);

      if (claims.sub !== profile.sub || claims.email !== email) {
        throw new BadRequestException(
          'Invalid confirmation link or Google account',
        );
      }

      deliveryId = claims.deliveryId;
    }

    return { profile, email, deliveryId };
  }

  private async findOrLinkGoogleAccount(
    profile: TokenPayload,
    email: string,
    session: ClientSession,
    processId?: string,
  ): Promise<UserWithRoles> {
    const existing = await this.accounts.byGoogleSubject(profile.sub, session);

    if (existing) {
      return existing;
    }

    const registered = await this.accounts.existingEmail(email, session);
    let user: UserWithRoles | null;

    if (registered) {
      user = await this.accounts.linkRegisteredAccount(
        email,
        profile.sub,
        session,
      );
    } else {
      const nameParts = [profile.given_name, profile.family_name]
        .map((part) => part?.trim())
        .filter(Boolean);
      const name =
        profile.name?.trim() ||
        nameParts.join(' ') ||
        email.slice(0, email.lastIndexOf('@'));
      const fullName = [...name]
        .slice(0, ACCOUNT_FULL_NAME_MAX_LENGTH)
        .join('')
        .trimEnd();

      user = await this.createClientAccount(
        {
          email,
          googleSubject: profile.sub,
          fullName,
        },
        session,
      );
    }

    if (!user) {
      throw new ConflictException(
        'Use the existing sign-in method for this email',
      );
    }

    await this.audit.record(
      session,
      { type: 'guest' },
      processId,
      auditMutation(registered ? 'google.link' : 'google.create', {
        type: 'user',
        id: user.userId,
      }),
    );

    if (registered) {
      await this.notifyAccount(
        session,
        user.userId,
        'GOOGLE_LINKED',
        processId,
      );
    }

    return user;
  }

  private createClientAccount(
    data: Omit<NewAccount, 'userId' | 'roles' | 'emailVerifiedAt'>,
    session: ClientSession,
  ) {
    return this.roles.withClientRoleAssignment((roles) =>
      this.accounts.create(
        {
          ...data,
          userId: randomUUID(),
          roles,
          emailVerifiedAt: new Date(),
        },
        session,
      ),
    );
  }
}
