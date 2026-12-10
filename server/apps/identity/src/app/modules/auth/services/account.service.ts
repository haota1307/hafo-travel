import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isEmail } from 'class-validator';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';

import {
  ACCOUNT_FULL_NAME_MAX_LENGTH,
  isAccountFullNameValid,
} from '@common/constants/account-name.constants';
import { ROLE } from '@common/constants/enum/role.enum';
import type {
  EmailActionRequest,
  GoogleLoginRequest,
  InternalUser,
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
import { AccountEmailService } from '@identity/auth/services/account-email.service';
import { AuthService } from '@identity/auth/services/auth.service';
import { EmailActionTokenService } from '@identity/auth/services/email-action-token.service';
import type { AuthConfiguration } from '@identity/config/auth.configuration';
import { RoleService } from '@identity/role/services/role.service';
import {
  type AccountInvitation,
  ManagedAccountService,
} from '@identity/user/services/managed-account.service';
import { UserService } from '@identity/user/services/user.service';
import type { AccountAudience } from '@identity/user/user-access';

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);
  private readonly google = new OAuth2Client();
  private readonly config: AuthConfiguration;

  constructor(
    private readonly accounts: AccountRepository,
    private readonly users: UserService,
    private readonly managedAccounts: ManagedAccountService,
    private readonly sessions: AuthService,
    private readonly mail: AccountEmailService,
    private readonly tokens: EmailActionTokenService,
    private readonly roles: RoleService,
    configuration: ConfigService,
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

    const token = await this.tokens.issue('verify-email', address);
    await this.mail.send('verify-email', address, token, locale, context);

    return {};
  }

  async inviteAccount(invitation: AccountInvitation, context: GrpcCallContext) {
    const { user, invitationVersion } =
      await this.managedAccounts.createInvitation(
        invitation,
        context.processId,
      );

    return this.sendInvitation(
      user,
      invitationVersion,
      invitation.request.locale,
      context,
    );
  }

  async resendAccountInvitation(
    input: ResendInternalUserInvitationRequest,
    context: GrpcCallContext,
    audience: AccountAudience = 'internal',
  ) {
    const { user, invitationVersion } =
      await this.managedAccounts.prepareInvitation(input, audience);

    return this.sendInvitation(user, invitationVersion, input.locale, context);
  }

  async acceptInvitation({ token, password }: ResetPasswordRequest) {
    const { sub, version, customer } = await this.tokens.read(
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
    );

    if (!accepted) {
      throw new BadRequestException('Invalid or used link');
    }

    return {};
  }

  async verifyEmail({ token, password, fullName }: VerifyEmailRequest) {
    const { sub: email } = await this.tokens.read('verify-email', token);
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
      await this.createClientAccount({
        email,
        fullName: name,
        passwordHash: await hashPassword(password),
      });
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

    if (user?.passwordHash && user.userId && !user.lockedAt) {
      const token = await this.tokens.issue(
        'reset-password',
        user._id.toHexString(),
        { version: user.credentialVersion },
      );
      await this.mail.send(
        'reset-password',
        user.email,
        token,
        locale,
        context,
      );
    }

    return {};
  }

  async resetPassword({ token, password }: ResetPasswordRequest) {
    const { sub, version } = await this.tokens.read('reset-password', token);

    if (!isProvisioningPasswordValid(password)) {
      throw new BadRequestException('Invalid password');
    }

    const updated = await this.accounts.replacePassword(
      sub,
      version,
      await hashPassword(password),
    );

    if (!updated) {
      throw new BadRequestException('Invalid or used link');
    }

    return {};
  }

  async googleLogin(
    { credential, emailToken, locale }: GoogleLoginRequest,
    context: GrpcCallContext,
  ) {
    const { profile, email } = await this.verifyGoogleProfile(
      credential,
      emailToken,
    );
    const lookupStartedAt = Date.now();
    const existing = await this.accounts.byGoogleSubject(profile.sub);

    if (existing) {
      return this.sessions.startSession(existing, lookupStartedAt);
    }

    if (!emailToken && !email.endsWith('@gmail.com') && !profile.hd) {
      const confirmation = await this.tokens.issue(
        'verify-google',
        profile.sub,
        {
          email,
        },
      );
      await this.mail.send(
        'verify-google',
        email,
        confirmation,
        locale || 'vi',
        context,
      );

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

    if (emailToken) {
      const claims = await this.tokens.read('verify-google', emailToken);

      if (claims.sub !== profile.sub || claims.email !== email) {
        throw new BadRequestException(
          'Invalid confirmation link or Google account',
        );
      }
    }

    return { profile, email };
  }

  private async findOrLinkGoogleAccount(
    profile: TokenPayload,
    email: string,
  ): Promise<UserWithRoles> {
    try {
      if (!(await this.accounts.existingEmail(email))) {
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

        return await this.createClientAccount({
          email,
          googleSubject: profile.sub,
          fullName,
        });
      }
    } catch (error) {
      if (!isMongoDuplicateKeyError(error)) {
        throw error;
      }
    }

    let user: UserWithRoles | null = null;

    try {
      user = await this.accounts.linkRegisteredAccount(email, profile.sub);
    } catch (error) {
      if (!isMongoDuplicateKeyError(error)) {
        throw error;
      }
    }

    user ??= await this.accounts.byGoogleSubject(profile.sub);

    if (!user) {
      throw new ConflictException(
        'Use the existing sign-in method for this email',
      );
    }

    return user;
  }

  private async sendInvitation(
    user: InternalUser,
    invitationVersion: string,
    locale: string,
    context: GrpcCallContext,
  ) {
    try {
      const token = await this.tokens.issue('accept-invitation', user.userId, {
        version: invitationVersion,
        ...(user.role?.name === ROLE.CLIENT && { customer: true }),
      });
      await this.mail.send(
        'accept-invitation',
        user.email,
        token,
        locale,
        context,
      );

      return { user, invitationDelivery: 'sent' };
    } catch {
      this.logger.warn('Could not confirm account invitation delivery');

      return { user, invitationDelivery: 'unconfirmed' };
    }
  }

  private createClientAccount(
    data: Omit<NewAccount, 'userId' | 'roles' | 'emailVerifiedAt'>,
  ) {
    return this.roles.withClientRoleAssignment((roles) =>
      this.accounts.create({
        ...data,
        userId: randomUUID(),
        roles,
        emailVerifiedAt: new Date(),
      }),
    );
  }
}
