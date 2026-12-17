import { Column, Entity, PrimaryColumn } from 'typeorm';

import type { BankTransfer } from '@common/interfaces/grpc/payment/v1/payment';

@Entity('payments')
export class PaymentEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ name: 'reference_id', type: 'text' })
  referenceId: string;

  @Column({ name: 'collection_id', type: 'text' })
  collectionId: string;

  @Column({ name: 'payment_code', type: 'text' })
  paymentCode: string;

  @Column({
    type: 'bigint',
    transformer: { to: (amount: number) => amount, from: Number },
  })
  amount: number;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text' })
  status: 'PENDING' | 'SUCCEEDED' | 'EXPIRED' | 'CANCELLED';

  @Column({ name: 'status_version', type: 'integer' })
  statusVersion: number;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'bank_transfer', type: 'jsonb' })
  bankTransfer: BankTransfer;
}
