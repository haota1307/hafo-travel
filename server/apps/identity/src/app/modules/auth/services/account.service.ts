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

import {
  ACCOUNT_FULL_NAME_MAX_LENGTH,
  isAccountFullNameValid,
} from '@common/constants/account-name.constants';
import type {
  EmailActionRequest,
  GoogleLoginRequest,
  ResendInternalUserInvitationRequest,
  ResetPasswordRequest,
  VerifyEmailRequest,
} from '@common/interfaces/grpc/identity/v1/identity';
import type { UserWithRoles } from '@common/schemas/user.schema';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';
import {
  hashPassword,
  isProvisioningPasswordValid,
} from '@common/utils/password.util';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import {
  AccountRepository,
  type NewAccount,
} from '@identity/auth/repositories/account.repository';
import { AuthService } from '@identity/auth/services/auth.service';
import { EmailActionTokenService } from '@identity/auth/services/email-action-token.service';
import type { AuthConfiguration } from '@identity/config/auth.configuration';
import { EmailOutboxService } from '@identity/email-outbox/services/email-outbox.service';
import { RoleService } from '@identity/role/services/role.service';
import {
  type AccountInvitation,
  ManagedAccountService,
} from '@identity/user/services/managed-account.service';
import { UserService } from '@identity/user/services/user.service';
import type { AccountAudience } from '@identity/user/user-access';

@Injectable()
export class AccountService {
  private readonly google = new OAuth2Client();
  private readonly config: AuthConfiguration;

  constructor(
    private readonly accounts: AccountRepository,
    private readonly users: UserService,
    private readonly managedAccounts: ManagedAccountService,
    private readonly sessions: AuthService,
    private readonly tokens: EmailActionTokenService,
    private readonly roles: RoleService,
    configuration: ConfigService,
    private readonly outbox: EmailOutboxService,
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
    return this.managedAccounts.createInvitation(invitation, context.processId);
  }

  resendAccountInvitation(
    input: ResendInternalUserInvitationRequest,
    context: GrpcCallContext,
    audience: AccountAudience = 'internal',
  ) {
    return this.managedAccounts.resendInvitation(
      input,
      context.processId,
      audience,
    );
  }

  async acceptInvitation({ token, password }: ResetPasswordRequest) {
    const { sub, version, customer, deliveryId } = await this.tokens.read(
      'accept-invitation',
      token,
    );

    if (!version || !isProvisioningPasswordValid(password)) {
      throw new BadRequestException('Invalid account details');
    }

    const passwordHash = await hashPassword(password);
    const accepted = await this.managedAccounts.acceptInvitation(
      sub,
      version,
      passwordHash,
      customer ? 'customer' : 'internal',
      deliveryId,
    );

    if (!accepted) {
      throw new BadRequestException('Invalid or used link');
    }

    return {};
  }

  async verifyEmail({ token, password, fullName }: VerifyEmailRequest) {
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

      if (deliveryId) {
        await this.outbox.redeem('verify-email', email, deliveryId, (session) =>
          this.createClientAccount(data, session),
        );
      } else {
        await this.createClientAccount(data);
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

  async resetPassword({ token, password }: ResetPasswordRequest) {
    const { sub, version, deliveryId } = await this.tokens.read(
      'reset-password',
      token,
    );

    if (!isProvisioningPasswordValid(password)) {
      throw new BadRequestException('Invalid password');
    }

    const passwordHash = await hashPassword(password);
    const replacePassword = async (session?: ClientSession) => {
      const updated = await this.accounts.replacePassword(
        sub,
        version,
        passwordHash,
        session,
      );

      if (!updated) {
        throw new BadRequestException('Invalid or used link');
      }
    };

    if (deliveryId) {
      await this.outbox.redeem(
        'reset-password',
        sub,
        deliveryId,
        replacePassword,
      );
    } else {
      await replacePassword();
    }

    return {};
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

    if (deliveryId) {
      const redeem = () =>
        this.outbox.redeem(
          'verify-google',
          profile.sub,
          deliveryId,
          (session) => this.findOrLinkGoogleAccount(profile, email, session),
        );
      let user: UserWithRoles;

      try {
        user = await redeem();
      } catch (error) {
        if (!isMongoDuplicateKeyError(error)) {
          throw error;
        }

        user = await redeem();
      }

      return this.sessions.startSession(user, lookupStartedAt);
    }

    const existing = await this.accounts.byGoogleSubject(profile.sub);

    if (existing) {
      return this.sessions.startSession(existing, lookupStartedAt);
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

    const user = await this.findOrLinkGoogleAccount(profile, email);

    return this.sessions.startSession(user, lookupStartedAt);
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
    session?: ClientSession,
  ): Promise<UserWithRoles> {
    if (session) {
      const existing = await this.accounts.byGoogleSubject(
        profile.sub,
        session,
      );

      if (existing) {
        return existing;
      }
    }

    try {
      if (!(await this.accounts.existingEmail(email, session))) {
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

        return await this.createClientAccount(
          {
            email,
            googleSubject: profile.sub,
            fullName,
          },
          session,
        );
      }
    } catch (error) {
      if (session || !isMongoDuplicateKeyError(error)) {
        throw error;
      }
    }

    let user: UserWithRoles | null = null;

    try {
      user = await this.accounts.linkRegisteredAccount(
        email,
        profile.sub,
        session,
      );
    } catch (error) {
      if (session || !isMongoDuplicateKeyError(error)) {
        throw error;
      }
    }

    if (!user && !session) {
      user = await this.accounts.byGoogleSubject(profile.sub);
    }

    if (!user) {
      throw new ConflictException(
        'Use the existing sign-in method for this email',
      );
    }

    return user;
  }

  private createClientAccount(
    data: Omit<NewAccount, 'userId' | 'roles' | 'emailVerifiedAt'>,
    session?: ClientSession,
  ) {
    return this.roles.withClientRoleAssignment((roles) =>
      this.accounts.create(
        {
          ...data,
          userId: randomUUID(),
          roles,
          emailVerifiedAt: new Date(),
        },
        ...(session ? [session] : []),
      ),
    );
  }
}
