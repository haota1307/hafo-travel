import type { Connection } from 'mongoose';

import {
  terminalStatuses,
  type SagaInstance,
  type SagaSignalTrace,
} from '@common/schemas/saga.schema';

import type {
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
    await this.runs.createIndex({ expiresAt: 1 }, { sparse: true });
    await this.runs.createIndex(
      { startScope: 1 },
      { unique: true, sparse: true },
    );
  }

  async insert(run: SagaInstance, transaction?: SagaTransaction) {
    if (
      transaction !== undefined &&
      (!('inTransaction' in transaction) || !transaction.inTransaction())
    ) {
      throw new Error('Expected an active MongoDB transaction');
    }

    const { startScope, ...state } = run;

    if (!startScope) {
      await this.runs.insertOne(state, { session: transaction });

      return run;
    }

    const saved = await this.runs.findOneAndUpdate(
      { startScope },
      { $setOnInsert: state },
      {
        session: transaction,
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

  async find(id: string) {
    return this.runs.findOne<SagaInstance>({ id }, { projection: { _id: 0 } });
  }

  async due(now: number, definitions: readonly SagaDefinitionKey[]) {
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
      .limit(50)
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

  async save(run: SagaInstance, lease?: SagaLease) {
    const current = { id: run.id, revision: run.revision };
    const state = { ...run, revision: run.revision + 1 };

    delete state.signalTraces;

    if (!lease) {
      const result = await this.runs.updateOne(current, { $set: state });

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
