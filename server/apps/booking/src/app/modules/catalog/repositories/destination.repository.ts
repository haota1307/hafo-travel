import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';

import type { Destination } from '@common/interfaces/grpc/booking/v1/booking';
import {
  type BookingAuditContext,
  recordBookingAudit,
} from '@booking/common/booking-audit';

const fields =
  'id, name_vi AS "nameVi", name_en AS "nameEn", description, active, image';

@Injectable()
export class DestinationRepository {
  constructor(private readonly source: DataSource) {}

  list() {
    return this.source.query<Destination[]>(
      `SELECT ${fields} FROM destinations ORDER BY name_vi, id`,
    );
  }

  save(
    id: string | undefined,
    { nameVi, nameEn, description, active, image }: Omit<Destination, 'id'>,
    audit: BookingAuditContext,
  ) {
    return this.source.transaction(async (manager) => {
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
      );

      return row;
    });
  }

  delete(id: string, audit: BookingAuditContext) {
    return this.source.transaction(async (manager) => {
      try {
        const result = await manager.delete('destinations', { id });

        if (!result.affected) {
          throw new NotFoundException('DESTINATION_NOT_FOUND');
        }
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

      await recordBookingAudit(manager, audit, 'destination.delete', { id });

      return { id };
    });
  }
}
