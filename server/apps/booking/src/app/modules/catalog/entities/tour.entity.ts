import { Column, DeleteDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('tours')
export class TourEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ type: 'varchar', length: 120, unique: true })
  slug: string;

  @Column({ name: 'sort_order', type: 'integer', insert: false, update: false })
  sortOrder: number;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;

  @Column({ name: 'deleted_by', type: 'varchar', length: 128, nullable: true })
  deletedBy: string | null;
}
