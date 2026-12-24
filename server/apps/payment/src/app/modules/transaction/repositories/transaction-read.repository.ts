import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, type Repository } from 'typeorm';

import type {
  PAYMENT_SORT_FIELDS,
  TRANSACTION_SORT_FIELDS,
} from '@common/constants/payment.constants';
import type {
  ListPaymentsRequest,
  ListTransactionsRequest,
  PaymentOverviewQuery,
} from '@common/interfaces/grpc/payment/v1/payment';
import { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';
import { PaymentEntity } from '@common/entities/payment.entity';

type PaymentSort = (typeof PAYMENT_SORT_FIELDS)[number];

type PaymentListItem = PaymentEntity & {
  receipt?: Pick<IncomingTransferEntity, 'occurredAt'>;
};

const paymentStatus =
  "CASE WHEN payment.status = 'PENDING' AND payment.expiresAt <= :now THEN 'EXPIRED' ELSE payment.status END";

const paymentExpiry =
  "CASE WHEN payment.method = 'transfer' THEN payment.expiresAt END";

const paymentSortColumns: Record<PaymentSort, string> = {
  paymentCode: 'payment.paymentCode',
  customerName: 'lower(payment.customerName)',
  paymentType: 'payment.paymentType',
  method: 'payment.method',
  amount: 'payment.amount',
  createdAt: 'payment.createdAt',
  status: paymentStatus,
  expiresAt: paymentExpiry,
  paidAt: 'matched.occurredAt',
  createdBy: 'payment.createdBy',
};

type TransactionSort = (typeof TRANSACTION_SORT_FIELDS)[number];

const transactionSortColumns: Record<TransactionSort, string> = {
  transactionId: 'receipt.id',
  paymentCode: 'payment.paymentCode',
  customerName: 'lower(payment.customerName)',
  method: "coalesce(payment.method, 'transfer')",
  amount: 'receipt.amount',
  occurredAt: 'receipt.occurredAt',
  status:
    "CASE WHEN receipt.reconciliation IS NOT NULL THEN 'RECONCILED' WHEN receipt.reconciliationReason IS NOT NULL THEN 'RECONCILIATION_REQUIRED' ELSE 'MATCHED' END",
  bankCode: 'receipt.bankCode',
  referenceCode: 'receipt.referenceCode',
  collectedBy: "CASE WHEN payment.method = 'cash' THEN payment.createdBy END",
};

const paymentMovements = `WITH movements AS (
  SELECT payment.reference_id AS booking_id, receipt.occurred_at, receipt.amount, false AS is_refund
  FROM incoming_transfers receipt
  JOIN payments payment ON payment.id = receipt.payment_id
  WHERE payment.status = 'SUCCEEDED' AND payment.booking_code IS NOT NULL
    AND receipt.occurred_at >= $1 AND receipt.occurred_at < $2
  UNION ALL
  SELECT booking_id::text, occurred_at, amount, true
  FROM payment_refunds
  WHERE voided_at IS NULL AND occurred_at >= $1 AND occurred_at < $2
)`;

@Injectable()
export class TransactionReadRepository {
  constructor(
    @InjectRepository(PaymentEntity)
    private readonly payments: Repository<PaymentEntity>,
    @InjectRepository(IncomingTransferEntity)
    private readonly transfers: Repository<IncomingTransferEntity>,
  ) {}

  listBookingPayments(referenceId: string, skip: number, take: number) {
    return this.payments.findAndCount({
      where: { referenceId, bookingCode: Not(IsNull()) },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip,
      take,
    });
  }

  bookingReceiptTotals(from: string, to: string) {
    return this.payments.manager.query<{ bookingId: string; amount: string }[]>(
      `${paymentMovements}
       SELECT booking_id AS "bookingId",
         SUM(CASE WHEN is_refund THEN -amount ELSE amount END) AS amount
       FROM movements
       GROUP BY booking_id`,
      [from, to],
    );
  }

  overview({ from, to, granularity }: PaymentOverviewQuery) {
    return this.payments.manager.query<
      { start: Date; collected: string; refunded: string }[]
    >(
      `${paymentMovements}
       SELECT GREATEST($1::timestamptz, date_trunc($3, occurred_at, 'Asia/Ho_Chi_Minh')) AS start,
         COALESCE(SUM(amount) FILTER (WHERE NOT is_refund), 0) AS collected,
         COALESCE(SUM(amount) FILTER (WHERE is_refund), 0) AS refunded
       FROM movements
       GROUP BY 1
       ORDER BY 1`,
      [from, to, granularity],
    );
  }

  listPayments(
    skip: number,
    take: number,
    filters: ListPaymentsRequest & { sortBy: PaymentSort },
    now: Date,
  ): Promise<[PaymentListItem[], number]> {
    const query = this.payments
      .createQueryBuilder('payment')
      .leftJoinAndMapOne(
        'payment.receipt',
        IncomingTransferEntity,
        'matched',
        'matched.paymentId = payment.id',
      )
      .select(['payment', 'matched.occurredAt'])
      .setParameter('now', now);

    if (filters.search) {
      query.andWhere(
        `(strpos(lower(payment.paymentCode), lower(:search)) > 0
        OR strpos(lower(coalesce(payment.bookingCode, payment.referenceId)), lower(:search)) > 0
        OR strpos(lower(payment.customerName), lower(:search)) > 0
        OR strpos(payment.customerPhone, :search) > 0
        OR strpos(lower(payment.customerEmail), lower(:search)) > 0)`,
        { search: filters.search },
      );
    }

    const conditions = {
      method: 'payment.method =',
      status: `${paymentStatus} =`,
      paymentType: 'payment.paymentType =',
      createdFrom:
        "(payment.createdAt AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >=",
      createdTo: "(payment.createdAt AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <=",
      expiresFrom: `(${paymentExpiry} AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >=`,
      expiresTo: `(${paymentExpiry} AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <=`,
    };

    for (const [key, condition] of Object.entries(conditions)) {
      const value = filters[key as keyof typeof conditions];

      if (value !== undefined) {
        query.andWhere(`${condition} :${key}`, { [key]: value });
      }
    }

    return query
      .orderBy(
        paymentSortColumns[filters.sortBy],
        filters.sortOrder === 'asc' ? 'ASC' : 'DESC',
        'NULLS LAST',
      )
      .addOrderBy('payment.id', 'DESC')
      .offset(skip)
      .limit(take)
      .getManyAndCount();
  }

  list(
    skip: number,
    take: number,
    filters: ListTransactionsRequest & { sortBy: TransactionSort },
  ) {
    const { status, method, search, occurredFrom, occurredTo } = filters;
    const query = this.receipts();

    if (status) {
      query.andWhere({
        reconciliation: status === 'RECONCILED' ? Not(IsNull()) : IsNull(),
        reconciliationReason: status === 'MATCHED' ? IsNull() : Not(IsNull()),
      });
    }

    if (search) {
      query.andWhere(
        `(strpos(receipt.id::text, lower(:search)) > 0
        OR strpos(lower(receipt.providerTransactionId), lower(:search)) > 0
        OR strpos(lower(receipt.content), lower(:search)) > 0
        OR strpos(lower(receipt.referenceCode), lower(:search)) > 0
        OR strpos(lower(payment.paymentCode), lower(:search)) > 0
        OR strpos(lower(coalesce(payment.bookingCode, payment.referenceId)), lower(:search)) > 0
        OR strpos(lower(payment.customerName), lower(:search)) > 0
        OR strpos(payment.customerPhone, :search) > 0
        OR strpos(lower(payment.customerEmail), lower(:search)) > 0)`,
        { search },
      );
    }

    if (method) {
      query.andWhere(`${transactionSortColumns.method} = :method`, { method });
    }

    if (occurredFrom) {
      query.andWhere(
        "receipt.occurredAt >= (CAST(:occurredFrom AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')",
        { occurredFrom },
      );
    }

    if (occurredTo) {
      query.andWhere(
        "receipt.occurredAt < ((CAST(:occurredTo AS date) + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')",
        { occurredTo },
      );
    }

    query.orderBy(
      transactionSortColumns[filters.sortBy],
      filters.sortOrder === 'asc' ? 'ASC' : 'DESC',
      'NULLS LAST',
    );

    if (filters.sortBy !== 'transactionId') {
      query.addOrderBy('receipt.id', 'DESC');
    }

    return query.offset(skip).limit(take).getManyAndCount();
  }

  paymentHistory(paymentId: string) {
    return this.payments.manager.query<
      {
        paymentCode: string;
        action: string;
        performedAt: Date;
        actorUserId: string | null;
        reason: string | null;
      }[]
    >(
      `WITH requests AS (
         SELECT p.id, p.payment_code, p.created_at, p.created_by, p.method
         FROM payments p JOIN payments selected
           ON selected.collection_id = p.collection_id AND selected.reference_id = p.reference_id
         WHERE selected.id = $1
       )
       SELECT payment_code AS "paymentCode",
         CASE WHEN method = 'cash' OR row_number() OVER (ORDER BY created_at, id) = 1 THEN 'CREATED' ELSE 'REISSUED' END AS action,
         created_at AS "performedAt", created_by AS "actorUserId", NULL AS reason
       FROM requests
       UNION ALL
       SELECT r.payment_code, h.action, h.performed_at, h.actor_user_id, h.reason
       FROM requests r JOIN payment_history h ON h.payment_id = r.id
       ORDER BY "performedAt", "paymentCode", action`,
      [paymentId],
    );
  }

  paymentTransfers(paymentId: string) {
    return this.receipts()
      .where([{ paymentId }, { candidatePaymentId: paymentId }])
      .orderBy('receipt.occurredAt', 'DESC')
      .addOrderBy('receipt.id', 'DESC')
      .getMany();
  }

  findById(id: string) {
    return this.receipts().where({ id }).getOne();
  }

  private receipts() {
    return this.transfers
      .createQueryBuilder('receipt')
      .leftJoinAndMapOne(
        'receipt.payment',
        PaymentEntity,
        'payment',
        "payment.id = receipt.paymentId OR (receipt.paymentId IS NULL AND payment.id=receipt.candidatePaymentId AND payment.cancelledDepartureId IS NOT NULL AND payment.amount=receipt.amount AND payment.status IN ('CANCELLED','EXPIRED'))",
      )
      .select([
        'receipt',
        'payment.id',
        'payment.paymentCode',
        'payment.referenceId',
        'payment.bookingCode',
        'payment.customerName',
        'payment.method',
        'payment.status',
        'payment.createdBy',
      ]);
  }
}
