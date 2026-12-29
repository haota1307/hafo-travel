import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  Inject,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { isDateString } from 'class-validator';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import { ACCOUNT_ID_PATTERN } from '@common/constants/identity-list-sort.constants';
import { MEDIA_CONFIRMATION_RETRY_STATUSES } from '@common/constants/media.constants';
import type {
  UpdateCustomerRequest,
  UpdateInternalUserRequest,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  MEDIA_SERVICE_NAME,
  type MediaServiceClient,
} from '@common/interfaces/grpc/media/v1/media';
import { isAccountFullNameValid } from '@common/utils/account-name.util';
import {
  requestGrpcReadData,
  type GrpcCallContext,
} from '@common/utils/rpc.util';

import { auditUserUpdated } from '@identity/audit-outbox/mappers/audit-changes.mapper';
import { NotificationOutboxRepository } from '@identity/notification-outbox/repositories/notification-outbox.repository';
import { ManagedAccountRepository } from '@identity/user/repositories/managed-account.repository';
import { AccountWriteService } from '@identity/user/services/account-write.service';
import type { AccountAudience } from '@identity/user/user-access';

type ProfileInput = UpdateInternalUserRequest &
  Pick<UpdateCustomerRequest, 'supportStaffId'>;

@Injectable()
export class AccountProfileService implements OnModuleInit {
  private media: MediaServiceClient;

  constructor(
    private readonly writes: AccountWriteService,
    private readonly managedAccounts: ManagedAccountRepository,
    private readonly notifications: NotificationOutboxRepository,
    @Inject(GRPC_SERVICES.MEDIA_SERVICE)
    private readonly mediaClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.media =
      this.mediaClient.getService<MediaServiceClient>(MEDIA_SERVICE_NAME);
  }

  async updateProfile(
    input: ProfileInput,
    context: GrpcCallContext,
    audience: AccountAudience = 'internal',
  ) {
    const { processId } = context;
    const profile = await this.prepareProfile(input, context, audience);
    const { supportStaffId } = profile;

    return this.writes.withCurrentRole(
      input.userId,
      (current) =>
        this.writes.writeChange(
          current,
          { actorUserId: input.actorUserId, processId },
          async (session) => {
            if (supportStaffId) {
              const [staff] = await this.managedAccounts.listActiveInternal(
                supportStaffId,
                session,
              );

              if (!staff) {
                throw new ConflictException(
                  CODE_ERROR.CUSTOMER_SUPPORT_STAFF_UNAVAILABLE,
                );
              }
            }

            return this.managedAccounts.updateProfile(
              current.userId,
              current.role._id,
              profile,
              session,
            );
          },
          auditUserUpdated,
          audience,
          async (session, before, after) => {
            if (
              audience !== 'customer' ||
              before.supportStaffId === after.supportStaffId ||
              !after.supportAssignmentRevision
            ) {
              return;
            }

            await this.notifications.enqueue(
              session,
              {
                type: after.supportStaffId
                  ? 'CUSTOMER_SUPPORT_ASSIGNED'
                  : 'CUSTOMER_SUPPORT_UNASSIGNED',
                priority: 'NORMAL',
                occurrenceId: randomUUID(),
                occurredAt: after.updatedAt.toISOString(),
                actorUserId: input.actorUserId,
                assigneeUserId: after.supportStaffId,
                target: { kind: 'CUSTOMER', id: after.userId },
                data: { name: after.fullName },
                work: {
                  action: after.supportStaffId ? 'ASSIGN' : 'UNASSIGN',
                  key: 'support:' + after.userId,
                  version: after.supportAssignmentRevision,
                },
              },
              processId,
            );
          },
        ),
      audience,
    );
  }

  private async prepareProfile(
    input: ProfileInput,
    context: GrpcCallContext,
    audience: AccountAudience,
  ) {
    const { birthDate, supportStaffId } = input;
    const fullName = input.fullName?.trim();
    const phoneNumber = input.phoneNumber?.trim();
    const address = input.address?.trim();

    if (fullName !== undefined && !isAccountFullNameValid(fullName)) {
      throw new BadRequestException('Invalid account name');
    }
    if (
      input.avatarMediaId !== undefined &&
      audience === 'customer' &&
      input.actorUserId !== input.userId
    ) {
      throw new BadRequestException(
        'Expected the customer to update their own avatar',
      );
    }
    if (
      supportStaffId !== undefined &&
      (audience !== 'customer' ||
        (supportStaffId !== '' && !ACCOUNT_ID_PATTERN.test(supportStaffId)))
    ) {
      throw new BadRequestException('Invalid support staff ID');
    }

    const avatar = input.avatarMediaId
      ? await requestGrpcReadData(
          this.media.confirmUpload,
          { mediaId: input.avatarMediaId, actorUserId: input.actorUserId },
          { ...context, retryStatuses: MEDIA_CONFIRMATION_RETRY_STATUSES },
        )
      : undefined;

    if (avatar && !['jpg', 'png', 'webp'].includes(avatar.format)) {
      throw new BadRequestException('Unsupported avatar format');
    }

    const profile = {
      fullName,
      birthDate,
      phoneNumber,
      address,
      supportStaffId,
      avatar: input.avatarMediaId === '' ? null : avatar,
    };

    if (Object.values(profile).every((value) => value === undefined)) {
      throw new BadRequestException('Expected a profile field');
    }
    if (
      birthDate &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
        !isDateString(birthDate, { strict: true }) ||
        birthDate >
          new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Asia/Ho_Chi_Minh',
          }).format(new Date()))
    ) {
      throw new BadRequestException('Invalid birth date');
    }
    if (
      phoneNumber &&
      (phoneNumber.length > 32 ||
        !/^\+?[\d ().-]+$/.test(phoneNumber) ||
        !/^\d{7,15}$/.test(phoneNumber.replace(/\D/g, '')))
    ) {
      throw new BadRequestException('Invalid phone number');
    }
    if (address && address.length > 500) {
      throw new BadRequestException('Invalid address');
    }

    return profile;
  }
}
