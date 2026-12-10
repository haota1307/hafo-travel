import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { isDateString, isUUID } from 'class-validator';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  INQUIRY_QUEUES,
  INQUIRY_SORT_FIELDS,
  INQUIRY_STATUSES,
  INQUIRY_TRAVELER_COUNT_MAX,
  type InquiryStatus,
} from '@common/constants/inquiry.constants';
import type {
  BulkDeleteInquiriesRequest,
  BulkUpdateInquiriesRequest,
  CreateManagedInquiryRequest,
  CreatePublicInquiryRequest,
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
import { type GrpcCallContext, requestGrpcData } from '@common/utils/rpc.util';

import { locales, tourSlugPattern } from '@booking/catalog/catalog.constants';
import { requireBookingId } from '@booking/catalog/catalog.validation';
import { mapInquiry } from '@booking/inquiry/mappers/inquiry.mapper';
import {
  InquiryRepository,
  type InquiryChanges,
} from '@booking/inquiry/repositories/inquiry.repository';

function validTravelerCount(value: number | undefined): value is number {
  return (
    value !== undefined &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= INQUIRY_TRAVELER_COUNT_MAX
  );
}

@Injectable()
export class InquiryService implements OnModuleInit {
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

  async createPublic({
    departureSelection,
    ...contact
  }: CreatePublicInquiryRequest) {
    const { id } = await this.create(contact, {}, departureSelection);

    return { id };
  }

  async createManaged(
    { contact, processing }: CreateManagedInquiryRequest,
    context: GrpcCallContext,
  ) {
    const changes = await this.getChanges(processing ?? {}, context);
    const inquiry = await this.create(contact, changes);

    return mapInquiry(inquiry);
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
    const sortField = INQUIRY_SORT_FIELDS.find((field) => field === sortBy);
    const queueFilter = INQUIRY_QUEUES.find((value) => value === queue);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      search.length > 100 ||
      status.some(
        (value) => !INQUIRY_STATUSES.some((valid) => valid === value),
      ) ||
      owner.length > 100 ||
      owner.some((value) => value.length > 128) ||
      (queue !== undefined && !queueFilter) ||
      !sortField ||
      (sortOrder !== 'asc' && sortOrder !== 'desc')
    ) {
      throw new BadRequestException('Invalid inquiry filters');
    }

    const { items, total, statusCounts, ownerCounts } =
      await this.inquiries.list({
        page,
        limit,
        search: search.trim(),
        status,
        owner,
        queue: queueFilter,
        sortBy: sortField,
        sortOrder: sortOrder === 'asc' ? 'ASC' : 'DESC',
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

  delete(id: string, actorUserId: string) {
    if (!isUUID(id, '4') || !actorUserId?.trim() || actorUserId.length > 128) {
      throw new BadRequestException('Invalid inquiry deletion');
    }

    return this.inquiries.softDelete(id, actorUserId);
  }

  async bulkDelete({ ids = [], actorUserId }: BulkDeleteInquiriesRequest) {
    const uniqueIds = new Set(ids.map((id) => id.toLowerCase()));

    if (
      !ids.length ||
      ids.length > 100 ||
      uniqueIds.size !== ids.length ||
      ids.some((id) => !isUUID(id, '4')) ||
      !actorUserId?.trim() ||
      actorUserId.length > 128
    ) {
      throw new BadRequestException('Invalid inquiry deletion');
    }

    const deleted = await this.inquiries.softDeleteMany(
      [...uniqueIds],
      actorUserId,
    );

    return { deleted };
  }

  async update(
    { id, processing }: UpdateInquiryRequest,
    context: GrpcCallContext,
  ) {
    if (!isUUID(id, '4') || !processing) {
      throw new BadRequestException('Invalid inquiry update');
    }

    const changes = await this.getChanges(processing, context);

    if (!Object.keys(changes).length) {
      throw new BadRequestException('Provide an inquiry field to update');
    }

    const inquiry = await this.inquiries.update(id, changes);

    return mapInquiry(inquiry);
  }

  async bulkUpdate(
    { ids = [], status, ownerUserId }: BulkUpdateInquiriesRequest,
    context: GrpcCallContext,
  ) {
    const uniqueIds = new Set(ids.map((id) => id.toLowerCase()));

    if (
      !ids.length ||
      ids.length > 100 ||
      uniqueIds.size !== ids.length ||
      ids.some((id) => !isUUID(id, '4')) ||
      (status === undefined) === (ownerUserId === undefined)
    ) {
      throw new BadRequestException(
        'Provide inquiry IDs and one field to update',
      );
    }

    const changes = await this.getChanges({ status, ownerUserId }, context);
    const updated = await this.inquiries.updateMany([...uniqueIds], changes);

    return { updated };
  }

  async overview() {
    const { recent, ...counts } = await this.inquiries.overview();

    return { ...counts, recent: recent.map(mapInquiry) };
  }

  private async create(
    contact: InquiryContact | undefined,
    changes: InquiryChanges,
    selection?: InquiryDepartureSelectionInput,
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
      (retreatSlug && retreatSlug.length > 120)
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
      return this.inquiries.create(values);
    }

    const { departureDate, locale, adultCount, childCount, infantCount } =
      selection;

    if (
      !retreatSlug ||
      !tourSlugPattern.test(retreatSlug) ||
      !locales.some((supported) => supported === locale) ||
      !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(departureDate) ||
      !isDateString(departureDate, { strict: true }) ||
      !validTravelerCount(adultCount) ||
      adultCount < 1 ||
      !validTravelerCount(childCount) ||
      !validTravelerCount(infantCount)
    ) {
      throw new BadRequestException('Invalid departure selection');
    }

    return this.inquiries.createFromDeparture(values, retreatSlug, {
      departureId: requireBookingId(selection.departureId),
      departureDate,
      locale,
      adultCount,
      childCount,
      infantCount,
    });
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
    const { items } = await requestGrpcData(
      this.identity.listInquiryOwners,
      { userId: ownerUserId },
      context,
    );
    const owner = items.find(({ userId }) => userId === ownerUserId);

    if (!owner) {
      throw new BadRequestException('Select an active staff member');
    }

    return owner.name;
  }
}
