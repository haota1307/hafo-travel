import type { Connection } from 'mongoose';

import {
  terminalStatuses,
  type SagaInstance,
  type SagaSignalTrace,
} from '@common/schemas/saga.schema';

import {
  interventionStatuses,
  type SagaListQuery,
  type SagaRunPage,
} from './saga-list';
import type {
  SagaAfterSave,
  SagaDefinitionKey,
  SagaLease,
  SagaOrchestrationRepository,
  SagaTransaction,
} from './saga-orchestration.repository';

export class MongoSagaOrchestrationRepository implements SagaOrchestrationRepository {
  private readonly runs;

  constructor(private readonly connection: Connection) {
    if (!connection.db) {
      throw new Error('Saga storage requires an open MongoDB connection');
    }

    this.runs = connection.db.collection<SagaInstance>('saga_runs');
  }

  async install() {
    await this.runs.createIndex({ id: 1 }, { unique: true });
    await this.runs.createIndex({ dueAt: 1 });
    await this.runs.createIndex({ parentId: 1 }, { sparse: true });
    await this.runs.createIndex({ expiresAt: 1 }, { sparse: true });
    await this.runs.createIndex(
      { startScope: 1 },
      { unique: true, sparse: true },
    );
  }

  private session(transaction?: SagaTransaction) {
    if (
      transaction !== undefined &&
      (!('inTransaction' in transaction) || !transaction.inTransaction())
    ) {
      throw new Error('Expected an active MongoDB transaction');
    }

    return transaction;
  }

  async insert(run: SagaInstance, transaction?: SagaTransaction) {
    const session = this.session(transaction);
    const { startScope, ...state } = run;

    if (!startScope) {
      await this.runs.insertOne(state, { session });

      return run;
    }

    const saved = await this.runs.findOneAndUpdate(
      { startScope },
      { $setOnInsert: state },
      {
        session,
        upsert: true,
        returnDocument: 'after',
        projection: { id: 1, inputFingerprint: 1 },
      },
    );

    if (!saved) {
      throw new Error('Saga start could not be recovered');
    }

    return saved;
  }

  async find(id: string, transaction?: SagaTransaction) {
    return this.runs.findOne<SagaInstance>(
      { id },
      { projection: { _id: 0 }, session: this.session(transaction) },
    );
  }

  async list(query: SagaListQuery) {
    const search =
      query.search &&
      new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [page] = await this.runs
      .aggregate<SagaRunPage>([
        {
          $match: {
            ...(query.names && { name: { $in: query.names } }),
            ...(search && { $or: [{ id: search }, { references: search }] }),
            ...((query.from !== undefined || query.to !== undefined) && {
              updatedAt: {
                ...(query.from !== undefined && { $gte: query.from }),
                ...(query.to !== undefined && { $lte: query.to }),
              },
            }),
          },
        },
        {
          $set: {
            category: {
              $switch: {
                branches: [
                  {
                    case: {
                      $or: [
                        { $in: ['$status', interventionStatuses] },
                        { $and: ['$parentId', { $eq: ['$status', 'failed'] }] },
                      ],
                    },
                    then: 'intervention',
                  },
                  { case: { $eq: ['$status', 'waiting'] }, then: 'waiting' },
                  {
                    case: { $in: ['$status', terminalStatuses] },
                    then: 'completed',
                  },
                ],
                default: 'processing',
              },
            },
          },
        },
        ...(query.statuses
          ? [{ $match: { category: { $in: query.statuses } } }]
          : []),
        {
          $facet: {
            items: [
              { $set: { priority: { $eq: ['$category', 'intervention'] } } },
              { $sort: { priority: -1, updatedAt: -1, id: 1 } },
              { $skip: (query.page - 1) * query.pageSize },
              { $limit: query.pageSize },
              {
                $project: {
                  _id: 0,
                  id: 1,
                  name: 1,
                  references: 1,
                  category: 1,
                  startedAt: 1,
                  updatedAt: 1,
                  'steps.name': 1,
                  'steps.status': 1,
                  'steps.attempts': 1,
                  'steps.compensation': 1,
                },
              },
            ],
            counts: [
              { $group: { _id: '$category', count: { $sum: 1 } } },
              { $project: { category: '$_id', count: 1 } },
            ],
          },
        },
      ])
      .toArray();

    return page;
  }

  async children(parentId: string) {
    return this.runs
      .find<SagaInstance>({ parentId }, { projection: { _id: 0 } })
      .sort({ childKey: 1 })
      .toArray();
  }

  async expireChildren(
    parentId: string,
    expiresAt: number,
    transaction: SagaTransaction,
  ) {
    await this.runs.updateMany(
      { parentId, status: 'succeeded' },
      { $set: { expiresAt } },
      { session: this.session(transaction) },
    );
  }

  async due(
    now: number,
    definitions: readonly SagaDefinitionKey[],
    batchSize = 50,
  ) {
    if (!definitions.length) {
      return [];
    }

    const versions = definitions.map(({ name, version }) => ({
      name,
      version,
    }));

    return this.runs
      .find<SagaInstance>(
        { dueAt: { $lte: now }, $or: versions },
        { projection: { _id: 0 } },
      )
      .sort({ dueAt: 1 })
      .limit(batchSize)
      .toArray();
  }

  async cleanup(now: number) {
    const expired = {
      expiresAt: { $lte: now },
      status: { $in: terminalStatuses },
    };
    const runs = await this.runs
      .find(expired, { projection: { _id: 1 } })
      .sort({ expiresAt: 1 })
      .limit(50)
      .toArray();

    if (!runs.length) {
      return 0;
    }

    const result = await this.runs.deleteMany({
      ...expired,
      _id: { $in: runs.map(({ _id }) => _id) },
    });

    return result.deletedCount;
  }

  async save(
    run: SagaInstance,
    lease?: SagaLease,
    transaction?: SagaTransaction,
    afterSave?: SagaAfterSave,
  ): Promise<boolean> {
    if (transaction && lease) {
      throw new Error('Cannot use a worker lease in a caller transaction');
    }

    const current = { id: run.id, revision: run.revision };
    const state = { ...run, revision: run.revision + 1 };

    delete state.signalTraces;

    if (!lease) {
      if (afterSave && !transaction) {
        return this.connection.transaction((session) =>
          this.save(run, undefined, session, afterSave),
        );
      }

      const result = await this.runs.updateOne(
        current,
        { $set: state },
        { session: this.session(transaction) },
      );

      if (result.matchedCount && transaction) {
        await afterSave?.(transaction);
      }

      return result.matchedCount === 1;
    }

    return this.connection.transaction(async (session) => {
      const locked = await this.runs.updateOne(
        { ...current, dueAt: lease.until },
        { $inc: { revision: 1 } },
        { session },
      );

      if (!locked.matchedCount) {
        return false;
      }

      const now = lease.now?.() ?? { $toLong: '$$NOW' };
      const result = await this.runs.updateOne(
        {
          id: run.id,
          revision: state.revision,
          $expr: { $gt: ['$dueAt', now] },
        },
        { $set: state },
        { session },
      );

      if (!result.matchedCount) {
        await session.abortTransaction();

        return false;
      }

      await afterSave?.(session);

      return true;
    });
  }

  async traceSignal(id: string, trace: SagaSignalTrace) {
    const { step, signalId, fingerprint } = trace;

    await this.runs.updateOne(
      {
        id,
        signalTraces: { $not: { $elemMatch: { step, signalId, fingerprint } } },
      },
      { $push: { signalTraces: trace } },
    );
  }
}
