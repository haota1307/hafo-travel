import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, IsNull, type Repository } from 'typeorm';

import {
  INQUIRY_UNASSIGNED_OWNER,
  type InquiryQueue,
  type InquirySortField,
  type InquiryStatus,
} from '@common/constants/inquiry.constants';
import type {
  InquiryOwnerCount,
  InquiryStatusCount,
} from '@common/interfaces/grpc/booking/v1/booking';

import { InquiryEntity } from '@booking/inquiry/entities/inquiry.entity';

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

@Injectable()
export class InquiryRepository {
  constructor(
    @InjectRepository(InquiryEntity)
    private readonly inquiries: Repository<InquiryEntity>,
  ) {}

  create(values: Omit<InquiryEntity, 'createdAt' | 'deletedAt' | 'deletedBy'>) {
    return this.inquiries.save(this.inquiries.create(values));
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

  async softDelete(id: string, deletedBy: string) {
    const deleted = await this.softDeleteMany([id], deletedBy);

    if (deleted !== 1) {
      throw new NotFoundException('Inquiry not found');
    }

    return { id };
  }

  async softDeleteMany(ids: string[], deletedBy: string) {
    const result = await this.inquiries.update(
      { id: In(ids), deletedAt: IsNull() },
      { deletedAt: () => 'CURRENT_TIMESTAMP', deletedBy },
    );

    return result.affected ?? 0;
  }

  async update(id: string, changes: InquiryChanges) {
    return this.inquiries.manager.transaction(async (manager) => {
      const inquiries = manager.getRepository(InquiryEntity);
      const result = await inquiries.update(
        { id, deletedAt: IsNull() },
        changes,
      );

      if (result.affected !== 1) {
        throw new NotFoundException('Inquiry not found');
      }

      return inquiries.findOneByOrFail({ id });
    });
  }

  async updateMany(ids: string[], changes: InquiryChanges) {
    return this.inquiries.manager.transaction(async (manager) => {
      const result = await manager
        .getRepository(InquiryEntity)
        .update({ id: In(ids), deletedAt: IsNull() }, changes);

      if (result.affected !== ids.length) {
        throw new NotFoundException('One or more inquiries were not found');
      }

      return result.affected;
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
