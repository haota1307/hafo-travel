import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isEmail } from 'class-validator';
import type { ClientSession, Types } from 'mongoose';

import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import type {
  InviteInternalUserRequest,
  InviteCustomerRequest,
  ResendInternalUserInvitationRequest,
} from '@common/interfaces/grpc/identity/v1/identity';
import type { Role } from '@common/schemas/role.schema';
import { isAccountFullNameValid } from '@common/utils/account-name.util';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';

import {
  auditMutation,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { EmailOutboxService } from '@identity/email-outbox/services/email-outbox.service';
import { RoleService } from '@identity/role/services/role.service';
import { internalUserProfileMapper } from '@identity/user/mappers/user-profile.mapper';
import { ManagedAccountRepository } from '@identity/user/repositories/managed-account.repository';
import { UserRepository } from '@identity/user/repositories/user.repository';
import { AccountWriteService } from '@identity/user/services/account-write.service';
import {
  type AccountAudience,
  requireAssignableRole,
} from '@identity/user/user-access';

export type AccountInvitation =
  | { audience: 'customer'; request: InviteCustomerRequest }
  | { audience: 'internal'; request: InviteInternalUserRequest };

@Injectable()
export class AccountInvitationService {
  constructor(
    private readonly writes: AccountWriteService,
    private readonly managedAccounts: ManagedAccountRepository,
    private readonly users: UserRepository,
    private readonly roles: RoleService,
    private readonly audit: AuditOutboxService,
    private readonly emailOutbox: EmailOutboxService,
  ) {}

  async createInvitation(invitation: AccountInvitation, processId?: string) {
    const input = invitation.request;
    const fullName = input.fullName?.trim() ?? '';
    const email = input.email.trim().toLowerCase();

    if (!isAccountFullNameValid(fullName)) {
      throw new BadRequestException('Invalid account name');
    }
    if (!isEmail(email) || email.length > 254) {
      throw new BadRequestException('Invalid email');
    }
    if (await this.users.existsInsensitive(email)) {
      throw new ConflictException(CODE_ERROR.USER_ALREADY_EXISTS);
    }

    const userId = randomUUID();
    const invitationVersion = randomUUID();

    try {
      const create = (roles: [Types.ObjectId], role: Role) => {
        return this.audit.transact(
          { actorUserId: input.actorUserId, processId },
          async (session) => {
            const currentRole = await this.roles.lockAssignableRole(
              role,
              session,
            );

            if (invitation.audience === 'internal') {
              requireAssignableRole(currentRole);
            }

            const delivery = await this.enqueueInvitation(
              {
                userId,
                email,
                locale: input.locale,
                version: invitationVersion,
                audience: invitation.audience,
                processId,
              },
              session,
            );

            const user = await this.users.create(
              {
                fullName,
                email,
                userId,
                roles,
                invitationVersion,
                invitationDelivery: 'pending',
                invitationResendAt: delivery.resendAt,
              },
              session,
            );
            const profile = internalUserProfileMapper(
              {
                fullName,
                _id: user._id,
                email,
                userId,
                role: currentRole,
                status: 'pending',
                invitationDelivery: user.invitationDelivery,
                invitationResendAt: user.invitationResendAt,
                initialAdministrator: false,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
              },
              input.actorUserId,
            );

            return {
              value: profile,
              event: auditMutation(
                'invitation.create',
                { type: 'user', id: userId, displayName: fullName },
                [
                  { name: 'audience', after: invitation.audience },
                  { name: 'roleId', after: currentRole._id.toHexString() },
                ],
              ),
            };
          },
        );
      };

      const user =
        invitation.audience === 'customer'
          ? await this.roles.withClientRoleAssignment(create)
          : await this.roles.withRoleAssignment(
              invitation.request.roles,
              create,
            );

      return { user, invitationDelivery: 'pending' };
    } catch (error) {
      if (isMongoDuplicateKeyError(error)) {
        throw new ConflictException(CODE_ERROR.USER_ALREADY_EXISTS);
      }

      throw error;
    }
  }

  async resendInvitation(
    input: ResendInternalUserInvitationRequest,
    processId: string | undefined,
    audience: AccountAudience = 'internal',
  ) {
    const { userId, actorUserId, locale } = input;
    const version = randomUUID();

    try {
      return await this.writes.withCurrentRole(
        userId,
        (current) =>
          this.audit.transact({ actorUserId, processId }, async (session) => {
            if (current.status !== 'pending') {
              throw new ConflictException(
                'An invitation requires an unlocked account without a sign-in method',
              );
            }

            const delivery = await this.enqueueInvitation(
              {
                userId,
                email: current.email,
                locale,
                version,
                audience,
                processId,
              },
              session,
            );

            const queued = await this.managedAccounts.queueInvitation(
              userId,
              current.role._id,
              version,
              delivery.resendAt,
              session,
            );

            if (queued.modifiedCount !== 1) {
              throw new ConflictException(
                'Account changed. Reload and try again.',
              );
            }

            const updated = await this.managedAccounts.getRequired(
              userId,
              audience,
              session,
            );

            return {
              value: {
                user: internalUserProfileMapper(updated, actorUserId),
                invitationDelivery: 'pending',
              },
              event: auditMutation(
                'invitation.resend',
                { type: 'user', id: userId },
                [{ name: 'audience', after: audience }],
              ),
            };
          }),
        audience,
      );
    } catch (error) {
      if (isMongoDuplicateKeyError(error)) {
        throw new ConflictException(CODE_ERROR.INVITATION_RESEND_UNAVAILABLE);
      }

      throw error;
    }
  }

  async acceptInvitation(
    userId: string,
    invitationVersion: string,
    passwordHash: string,
    audience: AccountAudience = 'internal',
    deliveryId?: string,
    processId?: string,
  ) {
    try {
      return await this.writes.withCurrentRole(
        userId,
        (user) => {
          const input = {
            userId,
            roleId: user.role._id,
            invitationVersion,
            passwordHash,
          };

          const accept = async (session: ClientSession) => {
            if (
              !(await this.managedAccounts.acceptInvitation(input, session))
            ) {
              throw new BadRequestException('Invalid or used link');
            }

            await this.audit.record(
              session,
              { type: 'guest' },
              processId,
              auditMutation('invitation.accept', { type: 'user', id: userId }, [
                { name: 'audience', after: audience },
              ]),
            );

            return true;
          };

          if (deliveryId) {
            return this.emailOutbox.redeem(
              'accept-invitation',
              userId,
              deliveryId,
              accept,
            );
          }

          return this.audit.transaction(accept);
        },
        audience,
      );
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException
      ) {
        return false;
      }

      throw error;
    }
  }

  private async enqueueInvitation(
    {
      userId,
      email,
      locale,
      version,
      audience,
      processId,
    }: {
      userId: string;
      email: string;
      locale: string;
      version: string;
      audience: AccountAudience;
      processId?: string;
    },
    session: ClientSession,
  ) {
    const delivery = await this.emailOutbox.enqueue(
      {
        action: 'accept-invitation',
        subject: userId,
        email,
        locale,
        processId,
        claims: {
          version,
          ...(audience === 'customer' && { customer: true }),
        },
      },
      session,
    );

    if (!delivery) {
      throw new ConflictException(CODE_ERROR.INVITATION_RESEND_UNAVAILABLE);
    }

    return delivery;
  }
}
