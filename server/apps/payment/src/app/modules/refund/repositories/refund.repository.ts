import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import { auditFields } from '@common/audit-delivery/fields';
import { enqueueAuditEvent } from '@common/audit-delivery/postgres';
import type { AuditAction } from '@common/constants/audit.constants';
import type { REFUND_SORT_FIELDS } from '@common/constants/refund.constants';
import type { AuditField } from '@common/interfaces/grpc/audit/v1/audit';
import type {
  CreateRefundRequest,
  ListRefundsRequest,
  Refund,
  RefundAttachment,
  VoidRefundRequest,
} from '@common/interfaces/grpc/payment/v1/payment';
import {
  fingerprintCreateInput,
  IDEMPOTENCY_CONFLICT,
} from '@common/utils/create-idempotency.util';

import {
  refundLimitVnd,
  requireHistoricalRefundLimit,
} from '@payment/refund/domain/refund-limit';
import {
  attachRefundFiles,
  readRefundAttachments,
  removeRefundFile,
} from '@payment/refund/repositories/refund-attachment.repository';
import { PaymentEvents } from '@payment/transaction/payment-events';
import { enqueuePaymentEvent } from '@payment/transaction/repositories/payment-outbox.repository';

const refundColumns = `id AS "refundId", booking_id AS "bookingId",
  booking_code AS "bookingCode", code, amount, method, occurred_at AS "occurredAt",
  reason, reason_detail AS "reasonDetail", note, bank_reference AS "bankReference",
  created_by AS "createdBy",
  created_at AS "createdAt", voided_at AS "voidedAt", voided_by AS "voidedBy",
  void_reason AS "voidReason"`;

type RefundSort = (typeof REFUND_SORT_FIELDS)[number];

const refundSortColumns: Record<RefundSort, string> = {
  code: 'code',
  bookingCode: 'booking_code',
  amount: 'amount',
  method: 'method',
  reason: 'reason',
  status: '(voided_at IS NOT NULL)',
  occurredAt: 'occurred_at',
  createdBy: 'created_by',
  bankReference: 'bank_reference',
  createdAt: 'created_at',
};

export const bookingRefundTotal = `(
  SELECT coalesce(sum(amount), 0)
  FROM payment_refunds
  WHERE booking_id = CASE WHEN pg_input_is_valid($1::text, 'uuid')
    THEN $1::text::uuid END
    AND voided_at IS NULL
)`;

type RefundRow = Omit<
  Refund,
  | 'amount'
  | 'bankReference'
  | 'occurredAt'
  | 'createdAt'
  | 'voidedAt'
  | 'voidedBy'
  | 'voidReason'
  | 'attachments'
> & {
  amount: string;
  bankReference: string | null;
  occurredAt: Date;
  createdAt: Date;
  voidedAt: Date | null;
  voidedBy: string | null;
  voidReason: string | null;
};

function toRefund(
  row: RefundRow,
  attachments: RefundAttachment[] = [],
): Refund {
  return {
    refundId: row.refundId,
    bookingId: row.bookingId,
    bookingCode: row.bookingCode,
    code: row.code,
    amount: Number(row.amount),
    method: row.method,
    occurredAt: row.occurredAt.toISOString(),
    reason: row.reason,
    reasonDetail: row.reasonDetail ?? undefined,
    note: row.note ?? undefined,
    bankReference: row.bankReference ?? undefined,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    voidedAt: row.voidedAt?.toISOString(),
    voidedBy: row.voidedBy ?? undefined,
    voidReason: row.voidReason ?? undefined,
    attachments,
  };
}

function enqueueRefundAudit(
  transaction: EntityManager,
  row: RefundRow,
  action: Extract<AuditAction, `refund.${string}`>,
  actorUserId: string,
  now: Date,
  processId: string,
  fields: AuditField[],
) {
  return enqueueAuditEvent(transaction, {
    eventId: randomUUID(),
    schemaVersion: 1,
    source: 'payment',
    processId,
    action,
    actor: { type: 'staff', userId: actorUserId },
    occurredAt: now.toISOString(),
    target: { type: 'refund', id: row.refundId, code: row.code },
    changes: {
      details: {
        fields: auditFields(action, [
          { name: 'bookingCode', after: row.bookingCode },
          { name: 'amountVnd', after: row.amount },
          { name: 'paidAt', after: row.occurredAt.toISOString() },
          ...fields,
        ]),
      },
    },
  });
}

async function lockActiveRefund(transaction: EntityManager, refundId: string) {
  const [row] = await transaction.query<RefundRow[]>(
    `SELECT ${refundColumns}
     FROM payment_refunds
     WHERE id = $1
     FOR UPDATE`,
    [refundId],
  );

  if (!row) {
    throw new NotFoundException('Refund not found');
  }

  if (row.voidedAt) {
    throw new ConflictException('REFUND_ALREADY_VOIDED');
  }

  return row;
}

export function lockBookingRefunds(
  transaction: EntityManager,
  bookingId: string,
) {
  return transaction.query(
    'SELECT pg_advisory_xact_lock(hashtextextended(($1::uuid)::text, 2))',
    [bookingId],
  );
}

type RefundRequest = CreateRefundRequest & {
  refund: NonNullable<CreateRefundRequest['refund']>;
};

function refundFingerprint(input: RefundRequest['refund']) {
  const {
    amount,
    method,
    reason,
    reasonDetail,
    note,
    bankReference,
    occurredAt,
    attachmentIds,
  } = input;

  return fingerprintCreateInput({
    amount,
    method,
    reason,
    reasonDetail,
    note,
    bankReference,
    occurredAt: occurredAt ? new Date(occurredAt).toISOString() : undefined,
    attachmentIds: attachmentIds?.length
      ? attachmentIds.map((id) => id.toLowerCase()).sort()
      : undefined,
  });
}

export async function minimumRetainedSince(
  transaction: EntityManager,
  bookingId: string,
  since: Date,
  acceptedPaymentIds?: string[],
) {
  const [{ minimum }] = await transaction.query<{ minimum: string }[]>(
    `WITH movements AS (
         SELECT receipt.occurred_at, receipt.amount
         FROM incoming_transfers receipt
         JOIN payments payment ON payment.id = receipt.payment_id
         WHERE payment.reference_id = $1::text
           AND payment.booking_code IS NOT NULL
           AND payment.status = 'SUCCEEDED'
           AND ($3::uuid[] IS NULL OR payment.method='cash' OR payment.id=ANY($3::uuid[]))
         UNION ALL
         SELECT occurred_at, -amount
         FROM payment_refunds
         WHERE booking_id = $1::text::uuid AND voided_at IS NULL
         UNION ALL
         SELECT $2::timestamptz, 0
       ), balances AS (
         SELECT occurred_at, SUM(SUM(amount)) OVER (ORDER BY occurred_at) AS retained
         FROM movements
         GROUP BY occurred_at
       )
       SELECT MIN(retained) AS minimum
       FROM balances
       WHERE occurred_at >= $2`,
    [bookingId, since, acceptedPaymentIds],
  );

  return Number(minimum);
}

@Injectable()
export class RefundRepository {
  constructor(
    private readonly database: DataSource,
    private readonly events: PaymentEvents,
  ) {}

  async findByOperation(
    {
      refund: input,
      bookingStatus,
      totalVnd,
      acceptedPaymentIds = [],
    }: RefundRequest,
    transaction = this.database.manager,
  ) {
    const { actorUserId, bookingId } = input;
    const [existing] = await transaction.query<
      (RefundRow & { fingerprint: string })[]
    >(
      `SELECT ${refundColumns}, fingerprint
       FROM payment_refunds
       WHERE created_by = $1 AND idempotency_key = $2`,
      [actorUserId, input.idempotencyKey],
    );

    if (
      existing &&
      (existing.bookingId !== bookingId ||
        existing.fingerprint !== refundFingerprint(input))
    ) {
      throw new ConflictException(IDEMPOTENCY_CONFLICT);
    }

    const [{ retained }] = await transaction.query<{ retained: string }[]>(
      `SELECT (
         SELECT coalesce(sum(amount), 0)
         FROM payments
         WHERE reference_id = $1
           AND booking_code IS NOT NULL
           AND status = 'SUCCEEDED'
           AND (method='cash' OR id=ANY($2::uuid[]))
       ) - ${bookingRefundTotal} AS retained`,
      [bookingId, acceptedPaymentIds],
    );
    const refundableVnd = refundLimitVnd(
      bookingStatus,
      Number(retained),
      totalVnd,
    );

    if (existing) {
      const files = await readRefundAttachments(transaction, [
        existing.refundId,
      ]);

      return {
        refund: toRefund(existing, files.get(existing.refundId)),
        refundableVnd,
      };
    }

    return { refundableVnd, refund: undefined };
  }

  create(
    request: RefundRequest,
    now: Date,
    processId: string,
    attachments: RefundAttachment[],
  ) {
    const { refund: input, bookingCode, acceptedPaymentIds = [] } = request;
    const {
      bookingId,
      amount,
      method,
      reason,
      reasonDetail,
      note,
      bankReference,
      actorUserId,
    } = input;
    const occurredAt = input.occurredAt
      ? new Date(input.occurredAt)
      : undefined;
    const fingerprint = refundFingerprint(input);

    return this.database.transaction(async (transaction) => {
      await transaction.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 3))',
        [JSON.stringify([actorUserId, input.idempotencyKey])],
      );
      await transaction.query(
        'SELECT pg_advisory_xact_lock_shared(hashtextextended($1, 7))',
        [bookingId],
      );
      await lockBookingRefunds(transaction, bookingId);

      const result = await this.findByOperation(request, transaction);
      const { refundableVnd } = result;

      if (result.refund) {
        return result;
      }

      const newer = await transaction.query<{ sequence: number }[]>(
        `SELECT sequence FROM payment_adjustments
         WHERE booking_id=$1 AND sequence>$2 AND result IS NOT NULL LIMIT 1`,
        [bookingId, request.adjustmentSequence ?? 0],
      );

      if (newer.length) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }

      if (amount > refundableVnd) {
        return { refundableVnd };
      }

      const refundTime = occurredAt ?? now;
      const minimumRetainedVnd = await minimumRetainedSince(
        transaction,
        bookingId,
        refundTime,
        acceptedPaymentIds,
      );

      requireHistoricalRefundLimit(amount, minimumRetainedVnd);

      const [row] = await transaction.query<RefundRow[]>(
        `INSERT INTO payment_refunds (
           id, booking_id, booking_code, amount, method, occurred_at, reason,
           reason_detail, note, created_by, created_at, idempotency_key,
           fingerprint, bank_reference
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (booking_id, bank_reference)
           WHERE voided_at IS NULL AND bank_reference IS NOT NULL
           DO NOTHING
         RETURNING ${refundColumns}`,
        [
          randomUUID(),
          bookingId,
          bookingCode,
          amount,
          method,
          refundTime,
          reason,
          reasonDetail,
          note,
          actorUserId,
          now,
          input.idempotencyKey,
          fingerprint,
          bankReference,
        ],
      );

      if (!row) {
        throw new ConflictException('REFUND_BANK_REFERENCE_DUPLICATE');
      }

      await attachRefundFiles(transaction, row.refundId, attachments);
      await enqueueRefundAudit(
        transaction,
        row,
        'refund.create',
        actorUserId,
        row.createdAt,
        processId,
        [
          { name: 'status', after: 'active' },
          { name: 'attachmentCount', after: String(attachments.length) },
        ],
      );

      await enqueuePaymentEvent(
        transaction,
        this.events.refundChanged,
        bookingId,
        {
          actorUserId,
          refundId: row.refundId,
          bookingId,
          amount,
          voided: false,
          code: row.code,
          method: row.method,
          occurredAt: row.occurredAt.toISOString(),
        },
        processId,
      );

      return {
        refund: toRefund(row, attachments),
        refundableVnd: refundableVnd - amount,
      };
    });
  }

  async list(bookingId: string) {
    const rows = await this.database.query<RefundRow[]>(
      `SELECT ${refundColumns}
       FROM payment_refunds
       WHERE booking_id = $1
       ORDER BY created_at DESC, id DESC`,
      [bookingId],
    );

    const files = await readRefundAttachments(
      this.database,
      rows.map(({ refundId }) => refundId),
    );

    return rows.map((row) => toRefund(row, files.get(row.refundId)));
  }

  async get(refundId: string) {
    const [row] = await this.database.query<RefundRow[]>(
      `SELECT ${refundColumns}
       FROM payment_refunds
       WHERE id = $1`,
      [refundId],
    );

    if (!row) {
      return;
    }

    const files = await readRefundAttachments(this.database, [row.refundId]);

    return toRefund(row, files.get(row.refundId));
  }

  appendAttachments(
    refundId: string,
    attachments: RefundAttachment[],
    actorUserId: string,
    now: Date,
    processId: string,
  ) {
    return this.database.transaction(async (transaction) => {
      const row = await lockActiveRefund(transaction, refundId);
      const { files, previousCount } = await attachRefundFiles(
        transaction,
        refundId,
        attachments,
      );

      if (files.length > previousCount) {
        await enqueueRefundAudit(
          transaction,
          row,
          'refund.appendAttachments',
          actorUserId,
          now,
          processId,
          [
            {
              name: 'attachmentCount',
              before: String(previousCount),
              after: String(files.length),
            },
          ],
        );
      }

      return toRefund(row, files);
    });
  }

  removeAttachment(
    refundId: string,
    mediaId: string,
    actorUserId: string,
    now: Date,
    processId: string,
  ) {
    return this.database.transaction(async (transaction) => {
      const row = await lockActiveRefund(transaction, refundId);
      const files = await removeRefundFile(transaction, refundId, mediaId);

      await enqueueRefundAudit(
        transaction,
        row,
        'refund.removeAttachment',
        actorUserId,
        now,
        processId,
        [
          {
            name: 'attachmentCount',
            before: String(files.length + 1),
            after: String(files.length),
          },
        ],
      );

      return toRefund(row, files);
    });
  }

  listRefunds(
    offset: number,
    limit: number,
    {
      search,
      matchingBookingIds,
      occurredFrom,
      occurredTo,
      method,
      reason,
      status,
      createdBy,
      sortBy,
      sortOrder,
    }: ListRefundsRequest & { sortBy: RefundSort },
  ) {
    const parameters = [
      search ?? null,
      matchingBookingIds ?? [],
      occurredFrom ?? null,
      occurredTo ?? null,
      method ?? null,
      reason ?? null,
      status ?? null,
      createdBy ?? null,
    ];
    const where = `WHERE (
      $1::text IS NULL
      OR strpos(lower(code), lower($1)) > 0
      OR strpos(lower(booking_code), lower($1)) > 0
      OR strpos(lower(bank_reference), lower($1)) > 0
      OR booking_id = ANY($2::uuid[])
    )
    AND ($3::date IS NULL OR occurred_at >= ($3::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
    AND ($4::date IS NULL OR occurred_at < (($4::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
    AND ($5::text IS NULL OR method = $5)
    AND ($6::text IS NULL OR reason = $6)
    AND ($7::text IS NULL OR (voided_at IS NOT NULL) = ($7 = 'voided'))
    AND ($8::text IS NULL OR created_by = $8)`;
    const direction = sortOrder === 'asc' ? 'ASC' : 'DESC';
    const nulls = sortBy === 'bankReference' ? ' NULLS LAST' : '';

    return this.database.transaction('REPEATABLE READ', async (transaction) => {
      const rows = await transaction.query<RefundRow[]>(
        `SELECT ${refundColumns}
         FROM payment_refunds
         ${where}
         ORDER BY ${refundSortColumns[sortBy]} ${direction}${nulls}, id DESC
         OFFSET $9 LIMIT $10`,
        [...parameters, offset, limit],
      );
      const [{ total }] = await transaction.query<{ total: string }[]>(
        `SELECT count(*) AS total
         FROM payment_refunds
         ${where}`,
        parameters,
      );
      const creators = await transaction.query<{ createdBy: string }[]>(
        `SELECT DISTINCT created_by AS "createdBy"
         FROM payment_refunds
         ORDER BY created_by`,
      );

      const files = await readRefundAttachments(
        transaction,
        rows.map(({ refundId }) => refundId),
      );

      return {
        items: rows.map((row) => toRefund(row, files.get(row.refundId))),
        total: Number(total),
        createdByOptions: creators.map(({ createdBy }) => createdBy),
      };
    });
  }

  voidRefund(
    { refundId, actorUserId, reason }: VoidRefundRequest,
    now: Date,
    processId: string,
  ) {
    return this.database.transaction(async (transaction) => {
      const [existing] = await transaction.query<{ bookingId: string }[]>(
        'SELECT booking_id AS "bookingId" FROM payment_refunds WHERE id = $1',
        [refundId],
      );

      if (!existing) {
        throw new NotFoundException('Refund not found');
      }

      const { bookingId } = existing;
      await lockBookingRefunds(transaction, bookingId);

      const [[row]] = await transaction.query<[RefundRow[], number]>(
        `UPDATE payment_refunds
         SET voided_at = $2, voided_by = $3, void_reason = $4
         WHERE id = $1 AND voided_at IS NULL
         RETURNING ${refundColumns}`,
        [refundId, now, actorUserId, reason],
      );

      if (!row) {
        throw new ConflictException('REFUND_ALREADY_VOIDED');
      }

      const files = await readRefundAttachments(transaction, [row.refundId]);
      const refund = toRefund(row, files.get(row.refundId));

      await enqueueRefundAudit(
        transaction,
        row,
        'refund.void',
        actorUserId,
        now,
        processId,
        [{ name: 'status', before: 'active', after: 'voided' }],
      );

      await enqueuePaymentEvent(
        transaction,
        this.events.refundChanged,
        bookingId,
        {
          actorUserId,
          refundId: refund.refundId,
          bookingId,
          amount: refund.amount,
          voided: true,
        },
        processId,
      );

      return refund;
    });
  }
}
