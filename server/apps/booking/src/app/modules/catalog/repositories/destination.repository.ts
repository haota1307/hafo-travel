import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';

import type { TourLocale } from '@common/constants/tour.constants';
import type {
  Destination,
  TourUsageList,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  type BookingAuditContext,
  recordBookingAudit,
} from '@booking/common/booking-audit';

const fields =
  'id, name_vi AS "nameVi", name_en AS "nameEn", description, active, image';

function destinationChanges(previous?: Destination, next?: Destination) {
  return (
    ['nameVi', 'nameEn', 'description', 'active', 'mediaId'] as const
  ).flatMap((name) => {
    const before =
      name === 'mediaId'
        ? previous?.image?.mediaId
        : previous?.[name]?.toString();
    const after =
      name === 'mediaId' ? next?.image?.mediaId : next?.[name]?.toString();

    return before === after ? [] : [{ name, before, after }];
  });
}

@Injectable()
export class DestinationRepository {
  constructor(private readonly source: DataSource) {}

  list() {
    return this.source.query<Destination[]>(
      `SELECT ${fields}, (
         SELECT count(DISTINCT tour_id)::int FROM tour_destinations
         WHERE destination_id = destinations.id
       ) AS "usageCount"
       FROM destinations ORDER BY name_vi, id`,
    );
  }

  async usage(id: string, locale: TourLocale, includeDetails: boolean) {
    const [usage] = await this.source.query<TourUsageList[]>(
      `WITH linked AS (
         SELECT tour_id, coalesce(max(locale) FILTER (WHERE locale = $2), min(locale)) AS locale
         FROM tour_destinations WHERE destination_id = $1 GROUP BY tour_id
       )
       SELECT (SELECT count(*)::int FROM linked) AS total,
         CASE WHEN $3 THEN (
           SELECT coalesce(jsonb_agg(item ORDER BY title, id), '[]'::jsonb)
           FROM (
             SELECT tour.id, linked.locale, coalesce(nullif(content.draft_page->>'title', ''),
               content.published_page->>'title', tour.slug) AS title
             FROM linked JOIN tours tour ON tour.id = linked.tour_id
             JOIN tour_locales content USING (tour_id, locale)
             WHERE tour.deleted_at IS NULL
           ) item
         ) ELSE '[]'::jsonb END AS items
       FROM destinations WHERE id = $1`,
      [id, locale, includeDetails],
    );

    if (!usage) {
      throw new NotFoundException('DESTINATION_NOT_FOUND');
    }

    return usage;
  }

  save(
    id: string | undefined,
    { nameVi, nameEn, description, active, image }: Omit<Destination, 'id'>,
    audit: BookingAuditContext,
  ) {
    return this.source.transaction(async (manager) => {
      const [previous] = id
        ? await manager.query<Destination[]>(
            `SELECT ${fields} FROM destinations WHERE id = $1 FOR UPDATE`,
            [id],
          )
        : [];
      const values = [nameVi, nameEn, description, active, image ?? null];
      const [row] = id
        ? await manager.query<Destination[]>(
            `
          WITH updated AS (
            UPDATE destinations SET name_vi=$1,name_en=$2,description=$3,active=$4,image=$5
            WHERE id=$6 RETURNING *
          )
          SELECT ${fields} FROM updated
        `,
            [...values, id],
          )
        : await manager.query<Destination[]>(
            `
          INSERT INTO destinations (name_vi,name_en,description,active,image)
          VALUES ($1,$2,$3,$4,$5) RETURNING ${fields}
        `,
            values,
          );

      if (!row) {
        throw new NotFoundException('DESTINATION_NOT_FOUND');
      }

      if (row.active) {
        await manager.query('SELECT link_legacy_tour_destinations()');
      }

      await recordBookingAudit(
        manager,
        audit,
        id ? 'destination.update' : 'destination.create',
        { id: row.id },
        destinationChanges(previous, row),
      );

      return row;
    });
  }

  delete(id: string, audit: BookingAuditContext) {
    return this.source.transaction(async (manager) => {
      try {
        const [previous] = await manager.query<Destination[]>(
          `WITH removed AS (DELETE FROM destinations WHERE id = $1 RETURNING *)
           SELECT ${fields} FROM removed`,
          [id],
        );

        if (!previous) {
          throw new NotFoundException('DESTINATION_NOT_FOUND');
        }

        await recordBookingAudit(
          manager,
          audit,
          'destination.delete',
          { id },
          destinationChanges(previous),
        );
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          'code' in error &&
          error.code === '23503'
        ) {
          throw new ConflictException('DESTINATION_IN_USE');
        }

        throw error;
      }

      return { id };
    });
  }
}
