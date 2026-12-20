import { Column, Entity, PrimaryColumn } from 'typeorm';

import type { TransactionReconciliation } from '@common/interfaces/grpc/payment/v1/payment';
import type { ReconciliationReason } from '@common/interfaces/kafka/payment-events.dto';

@Entity('incoming_transfers')
export class IncomingTransferEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ type: 'text', nullable: true })
  provider?: string;

  @Column({ type: 'text' })
  source: 'mock' | 'webhook' | 'history' | 'cash';

  @Column({ type: 'text', nullable: true })
  note?: string;

  @Column({ name: 'provider_transaction_id', type: 'text', nullable: true })
  providerTransactionId?: string;

  @Column({ name: 'reference_code', type: 'text', nullable: true })
  referenceCode?: string | null;

  @Column({ name: 'bank_code', type: 'text', nullable: true })
  bankCode?: string;

  @Column({ name: 'account_number', type: 'text', nullable: true })
  accountNumber?: string;

  @Column({
    type: 'bigint',
    transformer: { to: (amount: number) => amount, from: Number },
  })
  amount: number;

  @Column({ type: 'text', nullable: true })
  content?: string;

  @Column({ type: 'text', nullable: true })
  code?: string | null;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @Column({ name: 'payment_id', type: 'uuid', nullable: true })
  paymentId?: string | null;

  @Column({ name: 'candidate_payment_id', type: 'uuid', nullable: true })
  candidatePaymentId?: string | null;

  @Column({ name: 'reconciliation_reason', type: 'text', nullable: true })
  reconciliationReason?: ReconciliationReason | null;

  @Column({ type: 'jsonb', nullable: true })
  reconciliation?: TransactionReconciliation | null;
}
