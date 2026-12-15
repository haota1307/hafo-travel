import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  PrimaryColumn,
} from 'typeorm';

import type { InquiryStatus } from '@common/constants/inquiry.constants';
import type { InquiryDepartureSelection } from '@common/interfaces/grpc/booking/v1/booking';

@Entity('inquiries')
export class InquiryEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ type: 'varchar', length: 256 })
  name: string;

  @Column({ type: 'varchar', length: 254, nullable: true })
  email: string | null;

  @Column({ name: 'phone_number', type: 'varchar', length: 32, nullable: true })
  phoneNumber: string | null;

  @Column({ type: 'text', nullable: true })
  message: string | null;

  @Column({
    name: 'retreat_slug',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  retreatSlug: string | null;

  @Column({
    name: 'departure_selection',
    type: 'jsonb',
    nullable: true,
    update: false,
  })
  departureSelection: InquiryDepartureSelection | null;

  @Column({ type: 'varchar', length: 10, default: 'new' })
  status: InquiryStatus;

  @Column({
    name: 'owner_user_id',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  ownerUserId: string | null;

  @Column({ name: 'owner_name', type: 'varchar', length: 256, nullable: true })
  ownerName: string | null;

  @Column({ name: 'follow_up', type: 'date', nullable: true })
  followUp: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;

  @Column({ name: 'deleted_by', type: 'varchar', length: 128, nullable: true })
  deletedBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
