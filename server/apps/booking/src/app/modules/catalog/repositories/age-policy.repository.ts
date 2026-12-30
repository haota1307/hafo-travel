import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';

import type { TourLocale } from '@common/constants/tour.constants';
import type {
  AgePolicy,
  TourUsageList,
  WriteAgePolicyRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  type BookingAuditContext,
  recordBookingAudit,
} from '@booking/common/booking-audit';

const fields =
  'id, name, child_min_age AS "childMinAge", adult_min_age AS "adultMinAge", active, is_default AS "isDefault"';

function agePolicyChanges(previous?: AgePolicy, next?: AgePolicy) {
  return (['name', 'childMinAge', 'adultMinAge', 'active'] as const).flatMap(
    (name) => {
      const before = previous?.[name]?.toString();
      const after = next?.[name]?.toString();

      return before === after ? [] : [{ name, before, after }];
    },
  );
}

@Injectable()
export class AgePolicyRepository {
  constructor(private readonly source: DataSource) {}

  list() {
    return this.source.query<AgePolicy[]>(
      `SELECT ${fields}, (
        SELECT count(*)::int FROM tours
        WHERE age_policy_id = age_policies.id AND deleted_at IS NULL
      ) AS "usageCount"
      FROM age_policies ORDER BY name, id`,
    );
  }

  async usage(id: string, locale: TourLocale, includeDetails: boolean) {
    const [usage] = await this.source.query<TourUsageList[]>(
      `WITH linked AS (
         SELECT id, slug FROM tours WHERE age_policy_id = $1 AND deleted_at IS NULL
       )
       SELECT (SELECT count(*)::int FROM linked) AS total,
         CASE WHEN $3 THEN (
           SELECT coalesce(jsonb_agg(item ORDER BY title, id), '[]'::jsonb)
           FROM (
             SELECT linked.id, content.locale, coalesce(nullif(content.draft_page->>'title', ''),
               content.published_page->>'title', linked.slug) AS title
             FROM linked JOIN LATERAL (
               SELECT locale, draft_page, published_page FROM tour_locales
               WHERE tour_id = linked.id ORDER BY (locale = $2) DESC, locale LIMIT 1
             ) content ON true
           ) item
         ) ELSE '[]'::jsonb END AS items
       FROM age_policies WHERE id = $1`,
      [id, locale, includeDetails],
    );

    if (!usage) {
      throw new NotFoundException('AGE_POLICY_NOT_FOUND');
    }

    return usage;
  }

  save(
    {
      id,
      name,
      childMinAge,
      adultMinAge,
      active,
      confirmDuplicateAges,
    }: Omit<WriteAgePolicyRequest, 'actorUserId'>,
    audit: BookingAuditContext,
  ) {
    return this.source.transaction(async (manager) => {
      const values = [name, childMinAge, adultMinAge, active];

      await manager.query('SELECT pg_advisory_xact_lock($1, $2)', [
        childMinAge,
        adultMinAge,
      ]);

      try {
        const [previous] = id
          ? await manager.query<AgePolicy[]>(
              `SELECT ${fields} FROM age_policies WHERE id=$1 FOR UPDATE`,
              [id],
            )
          : [];

        if (previous?.isDefault && !active) {
          throw new ConflictException('AGE_POLICY_DEFAULT_REQUIRED');
        }

        const [row] = id
          ? await manager.query<AgePolicy[]>(
              `WITH updated AS (
                 UPDATE age_policies SET name=$1, child_min_age=$2, adult_min_age=$3, active=$4
                 WHERE id=$5 RETURNING *
              )
              SELECT ${fields} FROM updated`,
              [...values, id],
            )
          : await manager.query<AgePolicy[]>(
              `INSERT INTO age_policies (name, child_min_age, adult_min_age, active)
               VALUES ($1,$2,$3,$4) RETURNING ${fields}`,
              values,
            );

        if (!row) {
          throw new NotFoundException('AGE_POLICY_NOT_FOUND');
        }
        if (!confirmDuplicateAges) {
          const [duplicate] = await manager.query<{ id: string }[]>(
            'SELECT id FROM age_policies WHERE child_min_age=$1 AND adult_min_age=$2 AND id<>$3 LIMIT 1',
            [childMinAge, adultMinAge, row.id],
          );

          if (duplicate) {
            throw new ConflictException('AGE_POLICY_DUPLICATE_AGES');
          }
        }

        await recordBookingAudit(
          manager,
          audit,
          id ? 'agePolicy.update' : 'agePolicy.create',
          { id: row.id },
          agePolicyChanges(previous, row),
        );

        return row;
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          'constraint' in error &&
          error.constraint === 'age_policies_name_unique'
        ) {
          throw new ConflictException('AGE_POLICY_NAME_TAKEN');
        }

        throw error;
      }
    });
  }

  setDefault(id: string, audit: BookingAuditContext) {
    return this.source.transaction(async (manager) => {
      await manager.query(
        "SELECT pg_advisory_xact_lock(hashtext('age_policies.default'))",
      );
      const [next] = await manager.query<AgePolicy[]>(
        `SELECT ${fields} FROM age_policies WHERE id=$1 FOR UPDATE`,
        [id],
      );

      if (!next) {
        throw new NotFoundException('AGE_POLICY_NOT_FOUND');
      }
      if (!next.active) {
        throw new ConflictException('AGE_POLICY_INACTIVE');
      }
      if (next.isDefault) {
        return next;
      }

      const [previous] = await manager.query<AgePolicy[]>(
        `WITH replaced AS (
           UPDATE age_policies SET is_default=false WHERE is_default RETURNING *
         )
         SELECT ${fields} FROM replaced`,
      );
      await manager.query(
        'UPDATE age_policies SET is_default=true WHERE id=$1',
        [id],
      );
      await recordBookingAudit(
        manager,
        audit,
        'agePolicy.setDefault',
        { id: next.id },
        [
          { name: 'policyId', before: previous.id, after: next.id },
          { name: 'name', before: previous.name, after: next.name },
        ],
      );

      return { ...next, isDefault: true };
    });
  }

  delete(id: string, audit: BookingAuditContext) {
    return this.source.transaction(async (manager) => {
      try {
        const [previous] = await manager.query<AgePolicy[]>(
          `SELECT ${fields} FROM age_policies WHERE id=$1 FOR UPDATE`,
          [id],
        );

        if (!previous) {
          throw new NotFoundException('AGE_POLICY_NOT_FOUND');
        }

        if (previous.isDefault) {
          throw new ConflictException('AGE_POLICY_DEFAULT_REQUIRED');
        }

        await manager.query('DELETE FROM age_policies WHERE id=$1', [id]);
        await recordBookingAudit(
          manager,
          audit,
          'agePolicy.delete',
          { id },
          agePolicyChanges(previous),
        );

        return { id };
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          'code' in error &&
          error.code === '23503'
        ) {
          throw new ConflictException('AGE_POLICY_IN_USE');
        }

        throw error;
      }
    });
  }
}
