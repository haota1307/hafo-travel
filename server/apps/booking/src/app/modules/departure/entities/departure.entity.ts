import { Column, DeleteDateColumn, Entity, PrimaryColumn } from 'typeorm';

import type { DepartureStatus } from '@common/constants/departure.constants';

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

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;

  @Column({ name: 'deleted_by', type: 'varchar', length: 128, nullable: true })
  deletedBy: string | null;
}
