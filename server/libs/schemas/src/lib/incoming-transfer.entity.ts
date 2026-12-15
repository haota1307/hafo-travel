import { Column, Entity, PrimaryColumn } from 'typeorm';

import type { TransactionReconciliation } from '@common/interfaces/grpc/payment/v1/payment';
import type { ReconciliationReason } from '@common/interfaces/kafka/payment-events.dto';

@Entity('incoming_transfers')
export class IncomingTransferEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ type: 'text' })
  provider: string;

  @Column({ type: 'text' })
  source: 'mock' | 'webhook' | 'history';

  @Column({ name: 'provider_transaction_id', type: 'text' })
  providerTransactionId: string;

  @Column({ name: 'reference_code', type: 'text', nullable: true })
  referenceCode?: string | null;

  @Column({ name: 'bank_code', type: 'text' })
  bankCode: string;

  @Column({ name: 'account_number', type: 'text' })
  accountNumber: string;

  @Column({
    type: 'bigint',
    transformer: { to: (amount: number) => amount, from: Number },
  })
  amount: number;

  @Column({ type: 'text' })
  content: string;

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
