import { Column, DeleteDateColumn, Entity, PrimaryColumn } from 'typeorm';

import type { TourAgePolicySource } from '@common/interfaces/grpc/booking/v1/booking';

@Entity('tours')
export class TourEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ type: 'varchar', length: 120, unique: true })
  slug: string;

  @Column({ name: 'public_id', type: 'integer', insert: false, update: false })
  publicId: number;

  @Column({ name: 'sort_order', type: 'integer', insert: false, update: false })
  sortOrder: number;

  @Column({ name: 'child_min_age', type: 'integer' })
  childMinAge: number;

  @Column({ name: 'adult_min_age', type: 'integer' })
  adultMinAge: number;

  @Column({ name: 'age_policy_id', type: 'uuid', nullable: true })
  agePolicyId: string | null;

  @Column({ name: 'age_policy_source', type: 'jsonb', nullable: true })
  agePolicySource: TourAgePolicySource | null;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;

  @Column({ name: 'deleted_by', type: 'varchar', length: 128, nullable: true })
  deletedBy: string | null;
}
