import { Column, Entity, PrimaryColumn } from 'typeorm';

import type { TourPage } from '@common/interfaces/grpc/booking/v1/booking';

import type { TourLocale } from '@booking/catalog/catalog.constants';

@Entity('tour_locales')
export class TourLocaleEntity {
  @PrimaryColumn({ name: 'tour_id', type: 'uuid' })
  tourId: string;

  @PrimaryColumn({ type: 'varchar', length: 2 })
  locale: TourLocale;

  @Column({ type: 'bigint' })
  version: string;

  @Column({ name: 'draft_page', type: 'jsonb' })
  draftPage: TourPage;

  @Column({ name: 'published_page', type: 'jsonb', nullable: true })
  publishedPage: TourPage | null;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;
}
