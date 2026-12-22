import { Column, Entity, PrimaryColumn } from 'typeorm';

import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';

export type BookingSnapshot = Pick<
  Booking,
  | 'discountVnd'
  | 'surchargeVnd'
  | 'discountReason'
  | 'surchargeReason'
  | 'name'
  | 'email'
  | 'phoneNumber'
  | 'adultPriceVnd'
  | 'childPriceVnd'
  | 'infantPriceVnd'
  | 'totalVnd'
  | 'guestAgeRules'
  | 'note'
  | 'confirmedBy'
  | 'confirmedAt'
  | 'confirmationNote'
  | 'cancellationReason'
  | 'cancellationNote'
  | 'cancelledBy'
  | 'cancelledAt'
  | 'inquiryId'
  | 'passengers'
  | 'customerUserId'
> & { customerLocale?: 'en' | 'vi' };

@Entity('bookings')
export class BookingEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({
    name: 'code_number',
    type: 'integer',
    insert: false,
    update: false,
  })
  codeNumber: number;

  @Column({ name: 'departure_id', type: 'uuid' })
  departureId: string;

  @Column({ name: 'adult_count', type: 'integer' })
  adultCount: number;

  @Column({ name: 'child_count', type: 'integer' })
  childCount: number;

  @Column({ name: 'infant_count', type: 'integer' })
  infantCount: number;

  @Column({ type: 'varchar', length: 12 })
  status: 'pending' | 'confirmed' | 'cancelled';

  @Column({ name: 'hold_expires_at', type: 'timestamptz' })
  holdExpiresAt: Date;

  @Column({ type: 'jsonb' })
  data: BookingSnapshot;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'varchar', length: 128 })
  createdBy: string;
}

@Entity('booking_history')
export class BookingHistoryEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId: string;

  @Column({ type: 'varchar', length: 40 })
  action: string;

  @Column({ name: 'actor_user_id', type: 'varchar', length: 128 })
  actorUserId: string;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'before_data', type: 'jsonb', nullable: true })
  beforeData: Booking | null;

  @Column({ name: 'after_data', type: 'jsonb' })
  afterData: Booking;
}
