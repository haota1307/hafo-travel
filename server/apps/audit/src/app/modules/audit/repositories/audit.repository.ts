import { AUDIT_ACTIONS } from '@common/constants/audit.constants';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { PipelineStage, QueryFilter } from 'mongoose';

import {
  type AuditEvent,
  type AuditEventData,
  type AuditEventModel,
  AuditEventModelName,
} from '@common/schemas/audit-event.schema';

import type { AuditQuery } from '@audit/audit-query';
import { auditSortLabel } from '@audit/audit-sort';

const eventOrder = { occurredAt: -1, eventId: -1 } as const;

const searchFields = [
  'actor.displayName',
  'target.id',
  'target.code',
  'processId',
  'target.displayName',
  'target.displayNameVi',
  'target.displayNameEn',
  ...['roleCreated', 'roleDeleted'].flatMap((change) =>
    ['name', 'displayName', 'displayNameVi', 'displayNameEn'].map(
      (field) => 'changes.' + change + '.' + field,
    ),
  ),
  ...['name', 'displayName', 'displayNameVi', 'displayNameEn'].map(
    (field) => 'changes.roleUpdated.' + field + '.after',
  ),
];

const vietnameseLetters: Record<string, string> = {
  a: 'aàáạảãâầấậẩẫăằắặẳẵ',
  d: 'dđ',
  e: 'eèéẹẻẽêềếệểễ',
  i: 'iìíịỉĩ',
  o: 'oòóọỏõôồốộổỗơờớợởỡ',
  u: 'uùúụủũưừứựửữ',
  y: 'yỳýỵỷỹ',
};

type AuditPage = {
  events: AuditEventData[];
  totals: { count: number }[];
  actionCounts: { action: string; count: number }[];
};

@Injectable()
export class AuditRepository implements OnModuleInit {
  constructor(
    @InjectModel(AuditEventModelName)
    private readonly auditEventModel: AuditEventModel,
  ) {}

  async onModuleInit() {
    await this.auditEventModel.init();
  }

  create(event: AuditEventData) {
    return this.auditEventModel.create(event);
  }

  getByEventId(eventId: string) {
    return this.auditEventModel
      .findOne({ eventId })
      .select('-_id -createdAt -updatedAt')
      .lean()
      .exec();
  }

  list(query: AuditQuery) {
    const { limit, cursor } = query;
    const filter: QueryFilter<AuditEvent> = {
      $and: [this.baseFilter(query), this.actionFilter(query)],
    };

    if (cursor) {
      filter.$and = [
        ...(filter.$and ?? []),
        {
          $or: [
            { occurredAt: { $lt: cursor.occurredAt } },
            { occurredAt: cursor.occurredAt, eventId: { $lt: cursor.eventId } },
          ],
        },
      ];
    }

    const names = this.actorNames();

    return this.auditEventModel
      .aggregate<AuditEventData>([
        { $match: filter },
        ...(query.search ? [...names, this.searchFilter(query.search)] : []),
        { $sort: eventOrder },
        { $limit: limit + 1 },
        ...(query.search ? [] : names),
      ])
      .exec();
  }

  async listPage(query: AuditQuery, page: number) {
    const { limit, sort } = query;
    const actionFilter = this.actionFilter(query);
    const skip = (page - 1) * limit;
    const direction = sort?.direction ?? -1;
    const names = this.actorNames();
    const resolveBeforePaging = query.search || sort?.field === 'actor';
    const order: PipelineStage[] =
      sort && sort.field !== 'time'
        ? [
            { $set: { sortLabel: auditSortLabel(sort.field, sort.locale) } },
            { $sort: { sortLabel: direction, ...eventOrder } },
            { $unset: 'sortLabel' },
          ]
        : [{ $sort: { occurredAt: direction, eventId: direction } }];
    const aggregate = this.auditEventModel.aggregate<AuditPage>([
      { $match: this.baseFilter(query) },
      ...(resolveBeforePaging ? names : []),
      ...(query.search ? [this.searchFilter(query.search)] : []),
      ...order,
      {
        $facet: {
          events: [
            { $match: actionFilter },
            { $skip: skip },
            { $limit: limit },
            ...(resolveBeforePaging ? [] : names),
          ],
          totals: [{ $match: actionFilter }, { $count: 'count' }],
          actionCounts: [
            { $group: { _id: '$action', count: { $sum: 1 } } },
            { $project: { _id: 0, action: '$_id', count: 1 } },
          ],
        },
      },
    ]);

    if (sort && sort.field !== 'time') {
      aggregate.collation({ locale: sort.locale }).allowDiskUse(true);
    }

    const [result] = await aggregate.exec();

    return {
      events: result?.events ?? [],
      total: result?.totals[0]?.count ?? 0,
      actionCounts: result?.actionCounts ?? [],
    };
  }

  private actorNames(): PipelineStage.FacetPipelineStage[] {
    return [
      {
        $lookup: {
          from: this.auditEventModel.collection.name,
          let: {
            id: {
              $cond: [
                {
                  $and: [
                    { $in: ['$actor.type', ['staff', 'customer']] },
                    { $not: ['$actor.displayName'] },
                    '$actor.userId',
                  ],
                },
                '$actor.userId',
                false,
              ],
            },
            at: '$occurredAt',
          },
          pipeline: [
            {
              $match: {
                'actor.displayName': { $gt: '' },
                $expr: {
                  $and: [
                    { $eq: ['$actor.userId', '$$id'] },
                    { $lte: ['$occurredAt', '$$at'] },
                  ],
                },
              },
            },
            { $sort: eventOrder },
            { $limit: 1 },
            { $project: { _id: 0, name: '$actor.displayName' } },
          ],
          as: 'actorHistory',
        },
      },
      {
        $set: {
          'actor.displayName': {
            $ifNull: ['$actor.displayName', { $first: '$actorHistory.name' }],
          },
        },
      },
      { $unset: 'actorHistory' },
    ];
  }

  private baseFilter({
    from,
    to,
    actorUserId,
    target,
    modules,
    actorTypes,
    excludeDrafts,
  }: AuditQuery) {
    const filter: QueryFilter<AuditEvent> = {};

    if (modules?.length || excludeDrafts) {
      filter.action = {
        $in: Object.entries(AUDIT_ACTIONS)
          .filter(
            ([, entry]) =>
              (!modules?.length || modules.includes(entry.module)) &&
              !(excludeDrafts && entry.draft),
          )
          .map(([key]) => key),
      };
    }
    if (actorTypes?.length) {
      filter['actor.type'] = {
        $in: actorTypes.includes('unclassified')
          ? [...actorTypes, null]
          : actorTypes,
      };
    }
    if (from || to) {
      filter.occurredAt = {
        ...(from && { $gte: from }),
        ...(to && { $lt: to }),
      };
    }
    if (actorUserId) {
      filter['actor.userId'] = actorUserId;
    }
    if (target) {
      filter['target.type'] = target.type;
      filter['target.id'] = target.id;
    }

    return filter;
  }

  private searchFilter(search: string): PipelineStage.Match {
    const pattern = search
      .normalize('NFD')
      .toLowerCase()
      .replace(/\p{M}/gu, '')
      .replaceAll('đ', 'd')
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/[adeiouy]/g, (letter) => '[' + vietnameseLetters[letter] + ']');
    const name = new RegExp(pattern, 'i');

    return {
      $match: { $or: searchFields.map((field) => ({ [field]: name })) },
    };
  }

  private actionFilter({
    action,
    actions,
  }: AuditQuery): QueryFilter<AuditEvent> {
    if (actions?.length) {
      return { action: { $in: actions } };
    }

    return action ? { action } : {};
  }
}
