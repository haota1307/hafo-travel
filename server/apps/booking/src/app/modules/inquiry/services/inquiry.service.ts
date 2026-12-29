import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { isDateString, isUUID } from 'class-validator';
import type { EntityManager } from 'typeorm';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  INQUIRY_BULK_LIMIT,
  INQUIRY_QUEUES,
  INQUIRY_SORT_FIELDS,
  INQUIRY_STATUSES,
  INQUIRY_TRAVELER_COUNT_MAX,
  type InquiryStatus,
} from '@common/constants/inquiry.constants';
import {
  TOUR_LOCALES,
  TOUR_PAGE_LIMITS,
  TOUR_SLUG_PATTERN,
} from '@common/constants/tour.constants';
import type {
  BulkDeleteInquiriesRequest,
  BulkUpdateInquiriesRequest,
  CreateManagedInquiryRequest,
  CreatePublicInquiryRequest,
  CreatePublicInquiryResponse,
  InquiryContact,
  InquiryDepartureSelectionInput,
  InquiryProcessing,
  ListInquiriesRequest,
  UpdateInquiryRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import { notifyInquiry } from '@booking/inquiry/repositories/inquiry-notification';
import { getProcessId } from '@common/utils/string.util';
import {
  recordBookingAudit,
  type BookingAuditContext,
} from '@booking/common/booking-audit';
import type { InquiryEntity } from '@common/entities/inquiry.entity';
import { normalizeError } from '@common/utils/error.util';
import {
  type GrpcCallContext,
  requestGrpcReadData,
} from '@common/utils/rpc.util';

import {
  requireBookingId,
  requireDistinctBookingIds,
  requireListRange,
  requireListSort,
} from '@booking/common/booking.validation';
import { mapInquiry } from '@booking/inquiry/mappers/inquiry.mapper';
import {
  InquiryRepository,
  type InquiryChanges,
} from '@booking/inquiry/repositories/inquiry.repository';

const OWNER_LOOKUP_RESPONSE_MARGIN_MS = 250;
const OWNER_LOOKUP_RETRY_STATUSES = [408, 502, 503, 504];

function validTravelerCount(value: number | undefined): value is number {
  return (
    value !== undefined &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= INQUIRY_TRAVELER_COUNT_MAX
  );
}

function requireInquiryIds(ids: string[], message: string) {
  if (!ids.length || ids.length > INQUIRY_BULK_LIMIT) {
    throw new BadRequestException(message);
  }

  return requireDistinctBookingIds(ids, message, message);
}

@Injectable()
export class InquiryService implements OnModuleInit {
  private readonly logger = new Logger(InquiryService.name);
  private identity: IdentityServiceClient;

  constructor(
    private readonly inquiries: InquiryRepository,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
  }

  async createPublic(
    {
      departureSelection,
      idempotencyKey,
      ...contact
    }: CreatePublicInquiryRequest,
    replayOnly = false,
    processId = getProcessId(),
  ): Promise<CreatePublicInquiryResponse> {
    let replayed = false;
    let writeFailed = false;

    try {
      const result = await this.inquiries.withCreateKey(
        { operation: 'inquiry.public', key: idempotencyKey },
        { contact, departureSelection },
        async (manager) => {
          const inquiry = await this.create(
            contact,
            {},
            departureSelection,
            manager,
          );

          await this.recordCreation(manager, inquiry, {
            actor: { type: 'guest' },
            processId,
          });

          return { id: inquiry.id };
        },
        {
          replayOnly,
          onReplay: () => {
            replayed = true;
          },
          onWriteError: () => {
            writeFailed = true;
          },
        },
      );

      return { ...result, replayed };
    } catch (error) {
      if (writeFailed && normalizeError(error).statusCode >= 500) {
        this.logger.error('Public inquiry write was rolled back');

        return { id: '', notSaved: true };
      }

      throw error;
    }
  }

  async createManaged(
    {
      contact,
      processing,
      idempotencyKey,
      actorUserId,
    }: CreateManagedInquiryRequest,
    context: GrpcCallContext,
  ) {
    if (!actorUserId?.trim()) {
      throw new BadRequestException('Missing create actor');
    }

    return this.inquiries.withCreateKey(
      {
        operation: 'inquiry.manage',
        actorId: actorUserId,
        key: idempotencyKey,
      },
      { contact, processing },
      async (manager) => {
        const lookupContext =
          context.deadline === undefined
            ? context
            : {
                ...context,
                deadline:
                  Number(context.deadline) - OWNER_LOOKUP_RESPONSE_MARGIN_MS,
              };
        const changes = await this.getChanges(
          processing ?? {},
          lookupContext,
        ).catch((error: unknown) => {
          if (
            OWNER_LOOKUP_RETRY_STATUSES.includes(
              normalizeError(error).statusCode,
            )
          ) {
            throw new HttpException(
              'INQUIRY_OWNER_LOOKUP_UNAVAILABLE',
              HttpStatus.FAILED_DEPENDENCY,
            );
          }

          throw error;
        });

        const inquiry = await this.create(contact, changes, undefined, manager);

        await this.recordCreation(manager, inquiry, {
          actor: { type: 'staff', userId: actorUserId },
          processId: context.processId ?? getProcessId(),
        });

        return mapInquiry(inquiry);
      },
    );
  }

  async list({
    page = 1,
    limit = 10,
    search = '',
    status = [],
    owner = [],
    queue,
    sortBy = 'createdAt',
    sortOrder = 'desc',
  }: ListInquiriesRequest) {
    const message = 'Invalid inquiry filters';
    requireListRange(page, limit, search, message);

    const sort = requireListSort(
      INQUIRY_SORT_FIELDS,
      sortBy,
      sortOrder,
      message,
    );
    const queueFilter = INQUIRY_QUEUES.find((value) => value === queue);

    if (
      status.some(
        (value) => !INQUIRY_STATUSES.some((valid) => valid === value),
      ) ||
      owner.length > 100 ||
      owner.some((value) => value.length > 128) ||
      (queue !== undefined && !queueFilter)
    ) {
      throw new BadRequestException(message);
    }

    const { items, total, statusCounts, ownerCounts } =
      await this.inquiries.list({
        page,
        limit,
        search: search.trim(),
        status,
        owner,
        queue: queueFilter,
        sortBy: sort.sortBy ?? 'createdAt',
        sortOrder: sort.descending ? 'DESC' : 'ASC',
      });

    return { items: items.map(mapInquiry), total, statusCounts, ownerCounts };
  }

  async get(id: string) {
    if (!isUUID(id, '4')) {
      throw new BadRequestException('Invalid inquiry ID');
    }

    const inquiry = await this.inquiries.find(id);

    if (!inquiry) {
      throw new NotFoundException('Inquiry not found');
    }

    return mapInquiry(inquiry);
  }

  delete(id: string, actorUserId: string, processId = getProcessId()) {
    if (!isUUID(id, '4') || !actorUserId?.trim() || actorUserId.length > 128) {
      throw new BadRequestException('Invalid inquiry deletion');
    }

    return this.inquiries.softDelete(id, actorUserId, processId);
  }

  async bulkDelete(
    { ids = [], actorUserId }: BulkDeleteInquiriesRequest,
    processId = getProcessId(),
  ) {
    const uniqueIds = requireInquiryIds(ids, 'Invalid inquiry deletion');

    if (!actorUserId?.trim() || actorUserId.length > 128) {
      throw new BadRequestException('Invalid inquiry deletion');
    }

    const deleted = await this.inquiries.softDeleteMany(
      uniqueIds,
      actorUserId,
      processId,
    );

    return { deleted };
  }

  async update(
    { id, processing, actorUserId }: UpdateInquiryRequest,
    context: GrpcCallContext,
  ) {
    if (!isUUID(id, '4') || !processing || !actorUserId?.trim()) {
      throw new BadRequestException('Invalid inquiry update');
    }

    const changes = await this.getChanges(processing, context);

    if (!Object.keys(changes).length) {
      throw new BadRequestException('Provide an inquiry field to update');
    }

    const inquiry = await this.inquiries.update(id, changes, {
      actor: { type: 'staff', userId: actorUserId },
      processId: context.processId ?? getProcessId(),
    });

    return mapInquiry(inquiry);
  }

  async bulkUpdate(
    { ids = [], status, ownerUserId, actorUserId }: BulkUpdateInquiriesRequest,
    context: GrpcCallContext,
  ) {
    const message = 'Provide inquiry IDs and one field to update';
    const uniqueIds = requireInquiryIds(ids, message);

    if (
      !actorUserId?.trim() ||
      (status === undefined) === (ownerUserId === undefined)
    ) {
      throw new BadRequestException(message);
    }

    const changes = await this.getChanges({ status, ownerUserId }, context);
    const updated = await this.inquiries.updateMany(uniqueIds, changes, {
      actor: { type: 'staff', userId: actorUserId },
      processId: context.processId ?? getProcessId(),
    });

    return { updated };
  }

  async overview() {
    const { recent, ...counts } = await this.inquiries.overview();

    return { ...counts, recent: recent.map(mapInquiry) };
  }

  private async recordCreation(
    manager: EntityManager,
    inquiry: InquiryEntity,
    context: BookingAuditContext,
  ) {
    await recordBookingAudit(
      manager,
      context,
      'inquiry.create',
      { id: inquiry.id },
      [
        { name: 'status', after: inquiry.status },
        ...(inquiry.ownerUserId
          ? [{ name: 'ownerUserId', after: inquiry.ownerUserId }]
          : []),
        ...(inquiry.note ? [{ name: 'note' }] : []),
        ...(inquiry.followUp ? [{ name: 'followUp' }] : []),
      ],
    );

    if (inquiry.status !== 'closed') {
      await notifyInquiry(
        manager,
        inquiry,
        inquiry.ownerUserId ? 'ASSIGN' : 'OPEN',
        {
          ...context,
          occurredAt: inquiry.createdAt,
        },
      );
    }
  }

  private async create(
    contact: InquiryContact | undefined,
    changes: InquiryChanges,
    selection: InquiryDepartureSelectionInput | undefined,
    manager: EntityManager,
  ) {
    const name = contact?.name.trim();
    const email = contact?.email?.trim() || null;
    const phoneNumber = contact?.phoneNumber?.trim() || null;
    const message = contact?.message?.trim() || null;
    const retreatSlug = contact?.retreatSlug?.trim() || null;

    if (
      !name ||
      [...name].length > 256 ||
      (email && email.length > 254) ||
      (phoneNumber && phoneNumber.length > 32) ||
      (message && message.length > 5000) ||
      (retreatSlug && retreatSlug.length > TOUR_PAGE_LIMITS.slug)
    ) {
      throw new BadRequestException('Invalid inquiry contact');
    }
    if (!email && !phoneNumber) {
      throw new BadRequestException('Provide an email address or phone number');
    }

    const values = {
      id: randomUUID(),
      name,
      email,
      phoneNumber,
      message,
      retreatSlug,
      status: changes.status ?? ('new' as const),
      ownerUserId: changes.ownerUserId ?? null,
      ownerName: changes.ownerName ?? null,
      followUp: changes.followUp ?? null,
      note: changes.note ?? null,
    };

    if (!selection) {
      return this.inquiries.create(values, manager);
    }

    const { departureDate, locale, adultCount, childCount, infantCount } =
      selection;

    if (
      !retreatSlug ||
      !TOUR_SLUG_PATTERN.test(retreatSlug) ||
      !TOUR_LOCALES.some((supported) => supported === locale) ||
      !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(departureDate) ||
      !isDateString(departureDate, { strict: true }) ||
      !validTravelerCount(adultCount) ||
      adultCount < 1 ||
      !validTravelerCount(childCount) ||
      !validTravelerCount(infantCount)
    ) {
      throw new BadRequestException('Invalid departure selection');
    }

    return this.inquiries.createFromDeparture(
      values,
      retreatSlug,
      {
        departureId: requireBookingId(selection.departureId),
        departureDate,
        locale,
        adultCount,
        childCount,
        infantCount,
      },
      manager,
    );
  }

  private async getChanges(
    { status, ownerUserId, followUp, note }: InquiryProcessing,
    context: GrpcCallContext,
  ): Promise<InquiryChanges> {
    const changes: InquiryChanges = {};

    if (status !== undefined) {
      const validStatus: InquiryStatus | undefined = INQUIRY_STATUSES.find(
        (value) => value === status,
      );

      if (!validStatus) {
        throw new BadRequestException('Invalid inquiry status');
      }

      changes.status = validStatus;
    }
    if (followUp !== undefined) {
      if (
        followUp &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(followUp) ||
          !isDateString(followUp, { strict: true }))
      ) {
        throw new BadRequestException('Invalid inquiry follow-up date');
      }

      changes.followUp = followUp || null;
    }
    if (note !== undefined) {
      if (note.length > 2000) {
        throw new BadRequestException('Inquiry note exceeds 2000 characters');
      }

      changes.note = note.trim() || null;
    }
    if (ownerUserId !== undefined) {
      const ownerId = ownerUserId.trim();

      if (ownerId.length > 128) {
        throw new BadRequestException('Invalid inquiry owner');
      }

      changes.ownerUserId = ownerId || null;
      changes.ownerName = ownerId
        ? await this.getOwnerName(ownerId, context)
        : null;
    }

    return changes;
  }

  private async getOwnerName(ownerUserId: string, context: GrpcCallContext) {
    const { items } = await requestGrpcReadData(
      this.identity.listInquiryOwners,
      { userId: ownerUserId },
      { ...context, maxRetries: 2, retryStatuses: OWNER_LOOKUP_RETRY_STATUSES },
    );
    const owner = items.find(({ userId }) => userId === ownerUserId);

    if (!owner) {
      throw new BadRequestException('Select an active staff member');
    }

    return owner.name;
  }
}
