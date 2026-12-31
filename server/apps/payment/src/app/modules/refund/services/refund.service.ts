import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isIn, isISO8601, isUUID } from 'class-validator';

import {
  REFUND_BANK_REFERENCE_MAX_LENGTH,
  REFUND_METHODS,
  REFUND_REASONS,
  REFUND_SORT_FIELDS,
  REFUND_STATUSES,
} from '@common/constants/refund.constants';
import type {
  AppendRefundAttachmentsRequest,
  CreateRefundRequest,
  CreateRefundResponse,
  ListRefundsRequest,
  RemoveRefundAttachmentRequest,
  VoidRefundRequest,
} from '@common/interfaces/grpc/payment/v1/payment';
import { isDateOnly } from '@common/utils/date.util';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { getProcessId } from '@common/utils/string.util';

import { PaymentClock } from '@payment/common/payment-clock';
import { RefundRepository } from '@payment/refund/repositories/refund.repository';
import { RefundAttachmentService } from '@payment/refund/services/refund-attachment.service';

function isRefundTime(value: string) {
  return (
    isISO8601(value, { strict: true, strictSeparator: true }) &&
    /T.*(?:Z|[+-]\d\d:\d\d)$/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

@Injectable()
export class RefundService {
  constructor(
    private readonly refunds: RefundRepository,
    private readonly clock: PaymentClock,
    private readonly attachments: RefundAttachmentService,
  ) {}

  private normalize(request: CreateRefundRequest, now: Date) {
    const refund = request.refund;
    const occurredAt = refund?.occurredAt;
    const reasonDetail = refund?.reasonDetail?.trim() || undefined;
    const note = refund?.note?.trim() || undefined;
    const bankReference =
      refund?.method === 'transfer'
        ? refund.bankReference?.trim() || undefined
        : undefined;

    if (
      !refund ||
      !isUUID(refund.bookingId) ||
      !request.bookingCode ||
      !refund.actorUserId ||
      !refund.idempotencyKey ||
      !Number.isSafeInteger(refund.amount) ||
      refund.amount <= 0 ||
      !isIn(refund.method, REFUND_METHODS) ||
      (bankReference !== undefined &&
        bankReference.length > REFUND_BANK_REFERENCE_MAX_LENGTH) ||
      !isIn(refund.reason, REFUND_REASONS) ||
      (refund.reason === 'other' && !reasonDetail) ||
      (occurredAt !== undefined && !isRefundTime(occurredAt))
    ) {
      throw new BadRequestException('Invalid refund');
    }

    if (occurredAt && Date.parse(occurredAt) > now.getTime()) {
      throw new BadRequestException('REFUND_TIME_IN_FUTURE');
    }

    return {
      ...request,
      refund: {
        ...refund,
        bookingId: refund.bookingId.toLowerCase(),
        reasonDetail,
        note,
        bankReference,
      },
    };
  }

  findByOperation(request: CreateRefundRequest) {
    return this.refunds.findByOperation(
      this.normalize(request, this.clock.now()),
    );
  }

  async create(
    request: CreateRefundRequest,
    context: GrpcCallContext,
  ): Promise<CreateRefundResponse> {
    const now = this.clock.now();
    const normalized = this.normalize(request, now);
    const { attachmentIds, bookingId, actorUserId } = normalized.refund;

    if (attachmentIds?.length) {
      const existing = await this.refunds.findByOperation(normalized);

      if (existing.refund) {
        return existing;
      }
    }

    const attachments = await this.attachments.resolve(
      attachmentIds,
      bookingId,
      actorUserId,
      context,
    );

    return this.refunds.create(
      normalized,
      now,
      context.processId ?? getProcessId(),
      attachments,
    );
  }

  async list(bookingId: string) {
    if (!isUUID(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    return { refunds: await this.refunds.list(bookingId) };
  }

  async get(refundId: string) {
    if (!isUUID(refundId)) {
      throw new BadRequestException('Invalid refund ID');
    }

    const refund = await this.refunds.get(refundId);

    if (!refund) {
      throw new NotFoundException('Refund not found');
    }

    return refund;
  }

  async appendAttachments(
    { refundId, actorUserId, attachmentIds }: AppendRefundAttachmentsRequest,
    context: GrpcCallContext,
  ) {
    if (!actorUserId || !attachmentIds?.length) {
      throw new BadRequestException('Invalid refund attachments');
    }

    const refund = await this.get(refundId);

    if (refund.voidedAt) {
      throw new ConflictException('REFUND_ALREADY_VOIDED');
    }

    const files = await this.attachments.resolve(
      attachmentIds,
      refund.bookingId,
      actorUserId,
      context,
      refund.refundId,
    );

    return this.refunds.appendAttachments(
      refund.refundId,
      files,
      actorUserId,
      this.clock.now(),
      context.processId ?? getProcessId(),
    );
  }

  removeAttachment(
    { refundId, mediaId, actorUserId }: RemoveRefundAttachmentRequest,
    processId: string,
  ) {
    if (!isUUID(refundId) || !isUUID(mediaId) || !actorUserId) {
      throw new BadRequestException('Invalid refund attachment');
    }

    return this.refunds.removeAttachment(
      refundId.toLowerCase(),
      mediaId.toLowerCase(),
      actorUserId,
      this.clock.now(),
      processId,
    );
  }

  listRefunds(request: ListRefundsRequest) {
    const {
      page = 1,
      limit = 50,
      occurredFrom,
      occurredTo,
      method,
      reason,
      status,
      sortBy = 'occurredAt',
      sortOrder = 'desc',
    } = request;
    const search = request.search?.trim() || undefined;
    const sortField = REFUND_SORT_FIELDS.find((field) => field === sortBy);

    if (page < 1 || limit < 1 || limit > 100) {
      throw new BadRequestException('Invalid refund pagination');
    }

    for (const date of [occurredFrom, occurredTo]) {
      if (date !== undefined && !isDateOnly(date)) {
        throw new BadRequestException('Invalid refund payout date');
      }
    }

    if (
      (occurredFrom && occurredTo && occurredFrom > occurredTo) ||
      (method !== undefined && !isIn(method, REFUND_METHODS)) ||
      (reason !== undefined && !isIn(reason, REFUND_REASONS)) ||
      (status !== undefined && !isIn(status, REFUND_STATUSES)) ||
      !sortField ||
      !isIn(sortOrder, ['asc', 'desc']) ||
      (search && search.length > REFUND_BANK_REFERENCE_MAX_LENGTH)
    ) {
      throw new BadRequestException('Invalid refund filters');
    }

    return this.refunds.listRefunds((page - 1) * limit, limit, {
      ...request,
      search,
      sortBy: sortField,
      sortOrder,
    });
  }

  voidRefund(request: VoidRefundRequest, processId: string) {
    const { refundId, actorUserId } = request;
    const reason = request.reason?.trim();

    if (!isUUID(refundId) || !actorUserId || !reason) {
      throw new BadRequestException('Invalid refund cancellation');
    }

    return this.refunds.voidRefund(
      { ...request, reason },
      this.clock.now(),
      processId,
    );
  }
}
