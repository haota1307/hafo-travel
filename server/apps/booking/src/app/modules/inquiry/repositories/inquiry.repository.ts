import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, type EntityManager, In, type Repository } from 'typeorm';

import {
  DEPARTURE_UNAVAILABLE,
  INQUIRY_UNASSIGNED_OWNER,
  type InquiryQueue,
  type InquirySortField,
  type InquiryStatus,
} from '@common/constants/inquiry.constants';
import type {
  InquiryDepartureSelection,
  InquiryDepartureSelectionInput,
  InquiryOwnerCount,
  InquiryStatusCount,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { AuditField } from '@common/interfaces/grpc/audit/v1/audit';
import {
  recordBookingAudit,
  type BookingAuditContext,
} from '@booking/common/booking-audit';
import { getProcessId } from '@common/utils/string.util';
import { InquiryEntity } from '@common/entities/inquiry.entity';
import { notifyInquiry } from '@booking/inquiry/repositories/inquiry-notification';
import { TourEntity } from '@common/entities/tour.entity';

import {
  departureCode,
  departureDateText,
  eligiblePublicDeparture,
} from '@booking/departure/repositories/departure.expression';
import {
  type CreateOptions,
  type CreateScope,
  runIdempotentCreate,
} from '@booking/idempotency/create-idempotency';

const followUpToday =
  "inquiry.followUp = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AND inquiry.status <> 'closed'";

const normalizedInquiryName = String.raw`lower(translate(
  regexp_replace(normalize(inquiry.name, NFD), U&'[\0300-\036F]', '', 'g'),
  'Đđ', 'Dd'
))`;

type InquiryFilters = {
  page: number;
  limit: number;
  search: string;
  status: string[];
  owner: string[];
  queue?: InquiryQueue;
  sortBy: InquirySortField;
  sortOrder: 'ASC' | 'DESC';
};

export type InquiryChanges = {
  status?: InquiryStatus;
  ownerUserId?: string | null;
  ownerName?: string | null;
  followUp?: string | null;
  note?: string | null;
};

type InquiryCreateValues = Omit<
  InquiryEntity,
  'createdAt' | 'deletedAt' | 'deletedBy' | 'departureSelection'
>;

@Injectable()
export class InquiryRepository {
  constructor(
    @InjectRepository(InquiryEntity)
    private readonly inquiries: Repository<InquiryEntity>,
  ) {}

  withCreateKey<TResult>(
    scope: CreateScope,
    input: object,
    create: (transaction: EntityManager) => Promise<TResult>,
    options?: CreateOptions,
  ) {
    if (scope.key === undefined && !options?.replayOnly) {
      return this.inquiries.manager.transaction(create);
    }

    return runIdempotentCreate(
      this.inquiries.manager,
      scope,
      input,
      create,
      options,
    );
  }

  create(values: InquiryCreateValues, manager = this.inquiries.manager) {
    const inquiries = manager.getRepository(InquiryEntity);

    return inquiries.save(inquiries.create(values));
  }

  createFromDeparture(
    values: InquiryCreateValues,
    retreatSlug: string,
    {
      departureId,
      departureDate,
      locale,
      adultCount,
      childCount,
      infantCount,
    }: Required<InquiryDepartureSelectionInput>,
    manager: EntityManager,
  ) {
    const create = async (manager: EntityManager) => {
      const tour = await manager.findOne(TourEntity, {
        select: { id: true },
        where: { slug: retreatSlug },
        lock: { mode: 'pessimistic_read' },
      });

      if (!tour) {
        throw new ConflictException(DEPARTURE_UNAVAILABLE);
      }

      const [departure] = await manager.query<
        Pick<
          InquiryDepartureSelection,
          'departureId' | 'departureCode' | 'departureDate'
        >[]
      >(
        `SELECT departure.id AS "departureId", ${departureCode} AS "departureCode",
          ${departureDateText} AS "departureDate"
         FROM departures AS departure
         JOIN tour_locales AS content ON content.tour_id = departure.tour_id AND content.locale = $4
         WHERE departure.id = $1 AND departure.tour_id = $2 AND departure.departure_date = $3::date
          AND content.published_page IS NOT NULL AND ${eligiblePublicDeparture}
         FOR SHARE OF departure, content`,
        [departureId, tour.id, departureDate, locale],
      );

      if (!departure) {
        throw new ConflictException(DEPARTURE_UNAVAILABLE);
      }

      const inquiries = manager.getRepository(InquiryEntity);

      return inquiries.save(
        inquiries.create({
          ...values,
          departureSelection: {
            ...departure,
            adultCount,
            childCount,
            infantCount,
          },
        }),
      );
    };

    return manager.queryRunner?.isTransactionActive
      ? create(manager)
      : manager.transaction(create);
  }

  find(id: string) {
    return this.inquiries.findOneBy({ id });
  }

  async list({
    page,
    limit,
    search,
    status,
    owner,
    queue,
    sortBy,
    sortOrder,
  }: InquiryFilters) {
    return this.inquiries.manager.transaction(
      'REPEATABLE READ',
      async (manager) => {
        const query = manager.createQueryBuilder(InquiryEntity, 'inquiry');

        if (search) {
          const normalizedName = search
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .toLowerCase()
            .replaceAll('đ', 'd');

          query.andWhere(
            new Brackets((where) =>
              where
                .where(`strpos(${normalizedInquiryName}, :normalizedName) > 0`)
                .orWhere('strpos(CAST(inquiry.id AS text), lower(:search)) > 0')
                .orWhere('strpos(lower(inquiry.email), lower(:search)) > 0')
                .orWhere('strpos(inquiry.phoneNumber, :search) > 0'),
            ),
            { search, normalizedName: normalizedName || search },
          );
        }
        if (queue === 'unassigned') {
          query.andWhere('inquiry.ownerUserId IS NULL');
        }
        if (queue === 'follow-up') {
          query.andWhere(followUpToday);
        }

        const ownerFacets = query.clone();

        if (owner.length) {
          const assigned = owner.filter(
            (value) => value !== INQUIRY_UNASSIGNED_OWNER,
          );
          const includesUnassigned = owner.includes(INQUIRY_UNASSIGNED_OWNER);

          query.andWhere(
            new Brackets((where) => {
              if (assigned.length) {
                where.where('inquiry.ownerUserId IN (:...assigned)', {
                  assigned,
                });
              }
              if (includesUnassigned) {
                where.orWhere('inquiry.ownerUserId IS NULL');
              }
            }),
          );
        }

        const statusFacets = query.clone();

        if (status.length) {
          query.andWhere('inquiry.status IN (:...status)', { status });
          ownerFacets.andWhere('inquiry.status IN (:...status)', { status });
        }

        const [items, total] = await query
          .orderBy(`inquiry.${sortBy}`, sortOrder, 'NULLS LAST')
          .addOrderBy('inquiry.id', 'DESC')
          .skip((page - 1) * limit)
          .take(limit)
          .getManyAndCount();
        const statusCounts = await statusFacets
          .select('inquiry.status', 'status')
          .addSelect('COUNT(*)::int', 'count')
          .groupBy('inquiry.status')
          .getRawMany<InquiryStatusCount>();
        const ownerCounts = await ownerFacets
          .select('COALESCE(inquiry.ownerUserId, :unassigned)', 'userId')
          .setParameter('unassigned', INQUIRY_UNASSIGNED_OWNER)
          .addSelect("COALESCE(MAX(inquiry.ownerName), '')", 'name')
          .addSelect('COUNT(*)::int', 'count')
          .groupBy('inquiry.ownerUserId')
          .orderBy('name', 'ASC')
          .getRawMany<InquiryOwnerCount>();

        return { items, total, statusCounts, ownerCounts };
      },
    );
  }

  async softDelete(id: string, deletedBy: string, processId: string) {
    const deleted = await this.softDeleteMany([id], deletedBy, processId);

    if (deleted !== 1) {
      throw new NotFoundException('Inquiry not found');
    }

    return { id };
  }

  async softDeleteMany(ids: string[], deletedBy: string, processId: string) {
    return this.inquiries.manager.transaction(async (manager) => {
      const result = await manager
        .createQueryBuilder()
        .update(InquiryEntity)
        .set({ deletedAt: () => 'CURRENT_TIMESTAMP', deletedBy })
        .where('id IN (:...ids) AND deleted_at IS NULL', { ids })
        .returning('id')
        .execute();

      for (const { id } of result.raw as { id: string }[]) {
        await recordBookingAudit(
          manager,
          { actor: { type: 'staff', userId: deletedBy }, processId },
          'inquiry.delete',
          { id },
        );
      }

      return result.affected ?? 0;
    });
  }

  async update(
    id: string,
    changes: InquiryChanges,
    context: BookingAuditContext,
  ) {
    const [inquiry] = await this.applyChanges(
      [id],
      changes,
      context,
      'Inquiry not found',
    );

    return inquiry;
  }

  async updateMany(
    ids: string[],
    changes: InquiryChanges,
    context: BookingAuditContext,
  ) {
    const inquiries = await this.applyChanges(
      ids,
      changes,
      context,
      'One or more inquiries were not found',
    );

    return inquiries.length;
  }

  private applyChanges(
    ids: string[],
    changes: InquiryChanges,
    context: BookingAuditContext,
    missing: string,
  ) {
    return this.inquiries.manager.transaction(async (manager) => {
      const inquiries = manager.getRepository(InquiryEntity);
      const current = await inquiries
        .createQueryBuilder('inquiry')
        .where({ id: In(ids) })
        .orderBy('inquiry.id')
        .setLock('pessimistic_write')
        .getMany();

      if (current.length !== ids.length) {
        throw new NotFoundException(missing);
      }

      await inquiries.update({ id: In(ids) }, changes);

      for (const inquiry of current) {
        const fields: AuditField[] = [];

        for (const name of [
          'status',
          'ownerUserId',
          'followUp',
          'note',
          'ownerName',
        ] as const) {
          const before = inquiry[name];
          const after = changes[name];

          if (
            after === undefined ||
            before === after ||
            (name === 'ownerName' &&
              changes.ownerUserId !== inquiry.ownerUserId)
          ) {
            continue;
          }

          fields.push(
            name === 'status' || name === 'ownerUserId'
              ? { name, before: before ?? undefined, after: after ?? undefined }
              : { name },
          );
        }

        if (fields.length) {
          await recordBookingAudit(
            manager,
            context,
            'inquiry.update',
            { id: inquiry.id },
            fields,
          );
        }

        const previousOwner = inquiry.ownerUserId;
        const previousStatus = inquiry.status;
        const previousFollowUp = inquiry.followUp;

        Object.assign(inquiry, changes);

        if (inquiry.status === 'closed') {
          if (previousStatus !== 'closed') {
            await notifyInquiry(manager, inquiry, 'COMPLETE', context);
          }
        } else if (previousOwner !== inquiry.ownerUserId) {
          await notifyInquiry(
            manager,
            inquiry,
            inquiry.ownerUserId ? 'ASSIGN' : 'UNASSIGN',
            context,
          );
        } else if (previousFollowUp && previousFollowUp !== inquiry.followUp) {
          await notifyInquiry(manager, inquiry, 'RESCHEDULE', context);
        }
      }

      return current;
    });
  }

  async remindDue(now: Date) {
    await this.inquiries.manager.transaction(async (manager) => {
      const [due] = await manager.query<
        [Pick<InquiryEntity, 'id' | 'name' | 'ownerUserId'>[], number]
      >(
        `WITH local_time AS (
           SELECT $1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh' AS current_local
         )
         UPDATE inquiries SET reminded_follow_up = follow_up
         WHERE id IN (
           SELECT id FROM inquiries,local_time
           WHERE follow_up = current_local::date AND current_local::time >= TIME '08:00'
             AND deleted_at IS NULL AND status <> 'closed'
             AND reminded_follow_up IS DISTINCT FROM follow_up
           ORDER BY id LIMIT 100 FOR UPDATE OF inquiries SKIP LOCKED
         )
         RETURNING id,name,owner_user_id AS "ownerUserId"`,
        [now],
      );

      for (const inquiry of due) {
        await notifyInquiry(manager, inquiry, 'REMIND', {
          actor: { type: 'system' },
          processId: getProcessId(),
          occurredAt: now,
        });
      }
    });
  }

  async overview() {
    return this.inquiries.manager.transaction(
      'REPEATABLE READ',
      async (manager) => {
        const inquiries = manager.getRepository(InquiryEntity);
        const totals = await inquiries
          .createQueryBuilder('inquiry')
          .select(
            "COUNT(*) FILTER (WHERE inquiry.status = 'new')::int",
            'newCount',
          )
          .addSelect(
            'COUNT(*) FILTER (WHERE inquiry.ownerUserId IS NULL)::int',
            'unassignedCount',
          )
          .addSelect(
            `COUNT(*) FILTER (WHERE ${followUpToday})::int`,
            'followUpCount',
          )
          .getRawOne<{
            newCount: number;
            unassignedCount: number;
            followUpCount: number;
          }>();

        const recent = await inquiries.find({
          order: { createdAt: 'DESC', id: 'DESC' },
          take: 6,
        });

        return {
          newCount: totals?.newCount ?? 0,
          unassignedCount: totals?.unassignedCount ?? 0,
          followUpCount: totals?.followUpCount ?? 0,
          recent,
        };
      },
    );
  }
}
