import { Column, Entity, PrimaryColumn } from 'typeorm';

import type { BankTransfer } from '@common/interfaces/grpc/payment/v1/payment';

@Entity('payments')
export class PaymentEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ name: 'reference_id', type: 'text' })
  referenceId: string;

  @Column({ name: 'booking_code', type: 'text', nullable: true })
  bookingCode?: string;

  @Column({ name: 'customer_name', type: 'text', nullable: true })
  customerName?: string;

  @Column({
    name: 'customer_phone',
    type: 'text',
    nullable: true,
    select: false,
  })
  customerPhone?: string;

  @Column({
    name: 'customer_email',
    type: 'text',
    nullable: true,
    select: false,
  })
  customerEmail?: string;

  @Column({ name: 'created_by', type: 'text', nullable: true })
  createdBy?: string;

  @Column({ name: 'payment_type', type: 'text', nullable: true })
  paymentType?: string;

  @Column({ type: 'text', default: 'transfer' })
  method: 'transfer' | 'cash';

  @Column({ name: 'collection_id', type: 'text' })
  collectionId: string;

  @Column({ name: 'open_request', type: 'boolean', default: false })
  openRequest?: boolean;

  @Column({ name: 'cancelled_departure_id', type: 'uuid', nullable: true })
  cancelledDepartureId?: string;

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

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt?: Date;

  @Column({ name: 'bank_transfer', type: 'jsonb', nullable: true })
  bankTransfer?: BankTransfer;
}
