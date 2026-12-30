import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager, QueryFailedError } from 'typeorm';

import type { TourLocale } from '@common/constants/tour.constants';
import {
  departureCode,
  departureDateText,
  departureTourRows,
  tourTitle,
} from '@booking/departure/repositories/departure.expression';
import type {
  DepartureUsageList,
  MeetingPoint,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  type BookingAuditContext,
  recordBookingAudit,
} from '@booking/common/booking-audit';

const fields = `id, name_vi AS "nameVi", name_en AS "nameEn", address,
  maps_url AS "mapsUrl", directions_vi AS "directionsVi", directions_en AS "directionsEn", active`;

export const currentMeetingPoint = `(
  SELECT row_to_json(point) FROM (
    SELECT ${fields} FROM meeting_points WHERE id = departure.meeting_point_id
  ) point
)`;

export async function selectActiveMeetingPoint(
  manager: EntityManager,
  id: string,
) {
  const [point] = await manager.query<MeetingPoint[]>(
    `SELECT ${fields} FROM meeting_points WHERE id = $1 FOR SHARE`,
    [id],
  );

  if (!point) {
    throw new NotFoundException('MEETING_POINT_NOT_FOUND');
  }
  if (!point.active) {
    throw new ConflictException('MEETING_POINT_INACTIVE');
  }

  return point;
}

function meetingPointChanges(previous?: MeetingPoint, next?: MeetingPoint) {
  return (
    [
      'nameVi',
      'nameEn',
      'address',
      'mapsUrl',
      'directionsVi',
      'directionsEn',
      'active',
    ] as const
  ).flatMap((name) => {
    const before = previous?.[name].toString();
    const after = next?.[name].toString();

    return before === after ? [] : [{ name, before, after }];
  });
}

@Injectable()
export class MeetingPointRepository {
  constructor(private readonly source: DataSource) {}

  list() {
    return this.source.query<MeetingPoint[]>(
      `SELECT ${fields}, (
          SELECT count(*)::int FROM departures WHERE meeting_point_id = meeting_points.id
        ) AS "usageCount"
        FROM meeting_points ORDER BY name_vi, address, id`,
    );
  }

  async usage(
    id: string,
    locale: TourLocale,
    includeDetails: boolean,
    now: Date,
  ) {
    const [usage] = await this.source.query<DepartureUsageList[]>(
      `SELECT (SELECT count(*)::int FROM departures WHERE meeting_point_id = $2) AS total,
         CASE WHEN $3 THEN (
           SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', departure.id, 'code', ${departureCode}, 'title', ${tourTitle},
             'departureDate', ${departureDateText}
           ) ORDER BY (departure.operation_status IN ('preparing','gathering')
             AND departure.departure_date >= ($4::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) DESC,
             departure.departure_date, departure.code_number), '[]'::jsonb)
           ${departureTourRows}
           WHERE departure.meeting_point_id = $2 AND departure.deleted_at IS NULL
         ) ELSE '[]'::jsonb END AS items
       FROM meeting_points WHERE id = $2`,
      [locale, id, includeDetails, now],
    );

    if (!usage) {
      throw new NotFoundException('MEETING_POINT_NOT_FOUND');
    }

    return usage;
  }

  save(
    id: string | undefined,
    {
      nameVi,
      nameEn,
      address,
      mapsUrl,
      directionsVi,
      directionsEn,
      active,
    }: Omit<MeetingPoint, 'id'>,
    audit: BookingAuditContext,
  ) {
    return this.source.transaction(async (manager) => {
      const values = [
        nameVi,
        nameEn,
        address,
        mapsUrl,
        directionsVi,
        directionsEn,
        active,
      ];

      try {
        const [previous] = id
          ? await manager.query<MeetingPoint[]>(
              `SELECT ${fields} FROM meeting_points WHERE id = $1 FOR UPDATE`,
              [id],
            )
          : [];

        const [saved] = id
          ? await manager.query<MeetingPoint[]>(
              `WITH updated AS (
              UPDATE meeting_points SET name_vi=$1, name_en=$2, address=$3, maps_url=$4, directions_vi=$5, directions_en=$6, active=$7
              WHERE id=$8 RETURNING *
            ) SELECT ${fields} FROM updated`,
              [...values, id],
            )
          : await manager.query<MeetingPoint[]>(
              `INSERT INTO meeting_points (name_vi, name_en, address, maps_url, directions_vi, directions_en, active)
            VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${fields}`,
              values,
            );

        if (!saved) {
          throw new NotFoundException('MEETING_POINT_NOT_FOUND');
        }

        await recordBookingAudit(
          manager,
          audit,
          id ? 'meeting_point.update' : 'meeting_point.create',
          { id: saved.id },
          meetingPointChanges(previous, saved),
        );

        return saved;
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          'code' in error &&
          error.code === '23505'
        ) {
          throw new ConflictException('MEETING_POINT_DUPLICATE');
        }

        throw error;
      }
    });
  }

  delete(id: string, audit: BookingAuditContext) {
    return this.source.transaction(async (manager) => {
      try {
        await manager.query(
          'SELECT id FROM meeting_points WHERE id = $1 FOR UPDATE',
          [id],
        );
        const [linked] = await manager.query<{ id: string }[]>(
          'SELECT id FROM departures WHERE meeting_point_id = $1 LIMIT 1',
          [id],
        );

        if (linked) {
          throw new ConflictException('MEETING_POINT_IN_USE');
        }

        const [removed] = await manager.query<MeetingPoint[]>(
          `WITH removed AS (DELETE FROM meeting_points WHERE id = $1 RETURNING *)
        SELECT ${fields} FROM removed`,
          [id],
        );

        if (!removed) {
          throw new NotFoundException('MEETING_POINT_NOT_FOUND');
        }

        await recordBookingAudit(
          manager,
          audit,
          'meeting_point.delete',
          { id },
          meetingPointChanges(removed),
        );

        return { id };
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          'code' in error &&
          error.code === '23503'
        ) {
          throw new ConflictException('MEETING_POINT_IN_USE');
        }

        throw error;
      }
    });
  }
}
