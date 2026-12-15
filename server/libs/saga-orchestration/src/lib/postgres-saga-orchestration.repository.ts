import type { DataSource, EntityManager } from 'typeorm';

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

export class PostgresSagaOrchestrationRepository implements SagaOrchestrationRepository {
  constructor(private readonly source: DataSource) {}

  async install() {
    await this.source.query(`
      CREATE TABLE IF NOT EXISTS saga_runs (
        id text PRIMARY KEY,
        state jsonb NOT NULL,
        due_at bigint GENERATED ALWAYS AS ((state->>'dueAt')::bigint) STORED
      )
    `);
    await this.source.query(
      'CREATE INDEX IF NOT EXISTS saga_runs_due ON saga_runs (due_at) WHERE due_at IS NOT NULL',
    );
    await this.source.query(`
      CREATE INDEX IF NOT EXISTS saga_runs_expiry
      ON saga_runs (((state->>'expiresAt')::bigint))
      WHERE state->>'expiresAt' IS NOT NULL
    `);
    await this.source.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS saga_runs_start_scope
      ON saga_runs ((state->>'startScope')) WHERE state->>'startScope' IS NOT NULL
    `);
  }

  async insert(run: SagaInstance, transaction?: SagaTransaction) {
    if (
      transaction !== undefined &&
      (!('dataSource' in transaction) ||
        transaction.dataSource !== this.source ||
        !transaction.queryRunner?.isTransactionActive)
    ) {
      throw new Error(
        'Expected an active transaction on this PostgreSQL data source',
      );
    }

    const manager = transaction ?? this.source.manager;

    const inserted = await manager.query<{ id: string }[]>(
      `INSERT INTO saga_runs (id, state) VALUES ($1, $2)
       ON CONFLICT ((state->>'startScope')) WHERE state->>'startScope' IS NOT NULL
       DO NOTHING RETURNING id`,
      [run.id, run],
    );

    if (inserted.length) {
      return run;
    }

    const [existing] = await manager.query<
      Pick<SagaInstance, 'id' | 'inputFingerprint'>[]
    >(
      `SELECT id, state->>'inputFingerprint' AS "inputFingerprint"
       FROM saga_runs WHERE state->>'startScope' = $1`,
      [run.startScope],
    );

    if (!existing) {
      throw new Error('Saga start could not be recovered');
    }

    return existing;
  }

  async find(id: string) {
    const rows = await this.source.query<{ state: SagaInstance }[]>(
      'SELECT state FROM saga_runs WHERE id = $1',
      [id],
    );

    return rows[0]?.state ?? null;
  }

  async due(now: number, definitions: readonly SagaDefinitionKey[]) {
    const versions = definitions.map(({ name, version }) => ({
      name,
      version,
    }));
    const rows = await this.source.query<{ state: SagaInstance }[]>(
      `SELECT state FROM saga_runs
       WHERE due_at <= $1 AND (state->>'name', state->'version') IN (
         SELECT name, version FROM jsonb_to_recordset($2::jsonb) AS definitions(name text, version jsonb)
       )
       ORDER BY due_at LIMIT 50`,
      [now, JSON.stringify(versions)],
    );

    return rows.map(({ state }) => state);
  }

  async cleanup(now: number) {
    const deleted = await this.source.query<{ id: string }[]>(
      `WITH deleted AS (
         DELETE FROM saga_runs WHERE id IN (
           SELECT id FROM saga_runs
           WHERE state->>'expiresAt' IS NOT NULL AND (state->>'expiresAt')::bigint <= $1
             AND state->>'status' = ANY($2::text[])
           ORDER BY (state->>'expiresAt')::bigint LIMIT 50 FOR UPDATE SKIP LOCKED
         ) RETURNING id
       ) SELECT id FROM deleted`,
      [now, terminalStatuses],
    );

    return deleted.length;
  }

  async save(run: SagaInstance, lease?: SagaLease) {
    if (!lease) {
      return this.update(this.source.manager, run);
    }

    return this.source.transaction(async (manager) => {
      await manager.query('SELECT id FROM saga_runs WHERE id = $1 FOR UPDATE', [
        run.id,
      ]);

      return this.update(manager, run, lease);
    });
  }

  private async update(
    manager: EntityManager,
    run: SagaInstance,
    lease?: SagaLease,
  ) {
    const updated = await manager.query<{ id: string }[]>(
      `WITH updated AS (
         UPDATE saga_runs SET state = CASE WHEN state ? 'signalTraces'
           THEN jsonb_set($1::jsonb, '{signalTraces}', state->'signalTraces')
           ELSE $1::jsonb END
         WHERE id = $2 AND (state->>'revision')::bigint = $3
           AND ($4::bigint IS NULL OR (
             due_at = $4 AND due_at > COALESCE($5::bigint, EXTRACT(EPOCH FROM clock_timestamp()) * 1000)
           ))
         RETURNING id
       ) SELECT id FROM updated`,
      [
        { ...run, revision: run.revision + 1 },
        run.id,
        run.revision,
        lease?.until,
        lease?.now?.(),
      ],
    );

    return updated.length === 1;
  }

  async traceSignal(id: string, trace: SagaSignalTrace) {
    const { step, signalId, fingerprint } = trace;

    await this.source.query(
      `UPDATE saga_runs
       SET state = jsonb_set(state, '{signalTraces}', COALESCE(state->'signalTraces', '[]'::jsonb) || $2::jsonb)
       WHERE id = $1 AND NOT COALESCE(state->'signalTraces', '[]'::jsonb) @> $3::jsonb`,
      [id, trace, JSON.stringify([{ step, signalId, fingerprint }])],
    );
  }
}
