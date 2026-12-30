import { Column, DeleteDateColumn, Entity, PrimaryColumn } from 'typeorm';

import type { DepartureOperationStatus } from '@common/constants/departure-operation.constants';
import type { DepartureStatus } from '@common/constants/departure.constants';
import type {
  DepartureMeeting,
  MeetingPoint,
} from '@common/interfaces/grpc/booking/v1/booking';

@Entity('departures')
export class DepartureEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({
    name: 'code_number',
    type: 'integer',
    insert: false,
    update: false,
  })
  codeNumber: number;

  @Column({ name: 'tour_id', type: 'uuid' })
  tourId: string;

  @Column({ name: 'departure_date', type: 'date' })
  departureDate: string;

  @Column({ type: 'integer' })
  capacity: number;

  @Column({ name: 'price_vnd', type: 'bigint' })
  priceVnd: string;

  @Column({ name: 'child_price_vnd', type: 'bigint', nullable: true })
  childPriceVnd: string | null;

  @Column({ name: 'infant_price_vnd', type: 'bigint', nullable: true })
  infantPriceVnd: string | null;

  @Column({ type: 'varchar', length: 6, default: 'closed' })
  status: DepartureStatus;

  @Column({
    name: 'operation_status',
    type: 'varchar',
    length: 16,
    default: 'preparing',
  })
  operationStatus: DepartureOperationStatus;

  @Column({ name: 'operation_revision', type: 'integer', default: 0 })
  operationRevision: number;

  @Column({ name: 'operator_id', type: 'varchar', length: 128, nullable: true })
  operatorId: string | null;

  @Column({
    name: 'operator_name',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  operatorName: string | null;

  @Column({ name: 'meeting_details', type: 'jsonb', nullable: true })
  meetingDetails: DepartureMeeting | null;

  @Column({ name: 'meeting_point_id', type: 'uuid', nullable: true })
  meetingPointId: string | null;

  @Column({ name: 'meeting_point_source', type: 'jsonb', nullable: true })
  meetingPointSource: MeetingPoint | null;

  @Column({ name: 'meeting_revision', type: 'integer', default: 0 })
  meetingRevision: number;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;

  @Column({ name: 'deleted_by', type: 'varchar', length: 128, nullable: true })
  deletedBy: string | null;
}
