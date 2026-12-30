import type { DataSource, EntityManager } from 'typeorm';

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
      CREATE INDEX IF NOT EXISTS saga_runs_parent
      ON saga_runs ((state->>'parentId')) WHERE state->>'parentId' IS NOT NULL
    `);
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

  private session(transaction?: SagaTransaction) {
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

    return transaction ?? this.source.manager;
  }

  async insert(run: SagaInstance, transaction?: SagaTransaction) {
    const manager = this.session(transaction);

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

  async find(id: string, transaction?: SagaTransaction) {
    const rows = await this.session(transaction).query<
      { state: SagaInstance }[]
    >(
      `SELECT state FROM saga_runs WHERE id = $1${transaction ? ' FOR UPDATE' : ''}`,
      [id],
    );

    return rows[0]?.state ?? null;
  }

  async list(query: SagaListQuery) {
    const [page] = await this.source.query<SagaRunPage[]>(
      `WITH classified AS (
        SELECT id, (state->>'updatedAt')::bigint AS updated,
          CASE WHEN state->>'status' = ANY($1::text[]) OR
              (state->>'parentId' IS NOT NULL AND state->>'status' = 'failed') THEN 'intervention'
            WHEN state->>'status' = 'waiting' THEN 'waiting'
            WHEN state->>'status' = ANY($2::text[]) THEN 'completed'
            ELSE 'processing' END AS category
        FROM saga_runs
        WHERE ($3::text[] IS NULL OR state->>'name' = ANY($3))
          AND ($4::bigint IS NULL OR (state->>'updatedAt')::bigint >= $4)
          AND ($5::bigint IS NULL OR (state->>'updatedAt')::bigint <= $5)
          AND ($6::text IS NULL OR strpos(lower(id), lower($6)) > 0 OR EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(state->'references') AS code
            WHERE strpos(lower(code), lower($6)) > 0
          ))
      ), filtered AS (
        SELECT * FROM classified WHERE $7::text[] IS NULL OR category = ANY($7)
      ), paged AS (
        SELECT * FROM filtered
        ORDER BY (category = 'intervention') DESC, updated DESC NULLS LAST, id COLLATE "C"
        LIMIT $8 OFFSET $9
      )
      SELECT ARRAY(
        SELECT jsonb_build_object(
          'id', id, 'name', state->'name', 'references', state->'references',
          'startedAt', state->'startedAt', 'updatedAt', updated, 'category', category,
          'steps', ARRAY(
            SELECT jsonb_build_object(
              'name', step->'name', 'status', step->'status',
              'attempts', step->'attempts', 'compensation', step->'compensation'
            )
            FROM jsonb_array_elements(state->'steps') AS step
          )
        ) FROM paged JOIN saga_runs USING (id)
        ORDER BY (category = 'intervention') DESC, updated DESC NULLS LAST, id COLLATE "C"
      ) AS items, ARRAY(
        SELECT jsonb_build_object('category',category,'count',count(*))
        FROM filtered GROUP BY category
      ) AS counts`,
      [
        interventionStatuses,
        terminalStatuses,
        query.names,
        query.from,
        query.to,
        query.search,
        query.statuses,
        query.pageSize,
        (query.page - 1) * query.pageSize,
      ],
    );

    return page;
  }

  async children(parentId: string) {
    const rows = await this.source.query<{ state: SagaInstance }[]>(
      `SELECT state FROM saga_runs WHERE state->>'parentId' = $1
       ORDER BY state->>'childKey' COLLATE "C"`,
      [parentId],
    );

    return rows.map(({ state }) => state);
  }

  async expireChildren(
    parentId: string,
    expiresAt: number,
    transaction: SagaTransaction,
  ) {
    await this.session(transaction).query(
      `UPDATE saga_runs SET state = jsonb_set(state, '{expiresAt}', to_jsonb($2::bigint))
       WHERE state->>'parentId' = $1 AND state->>'status' = 'succeeded'`,
      [parentId, expiresAt],
    );
  }

  async due(
    now: number,
    definitions: readonly SagaDefinitionKey[],
    batchSize = 50,
  ) {
    const versions = definitions.map(({ name, version }) => ({
      name,
      version,
    }));
    const rows = await this.source.query<{ state: SagaInstance }[]>(
      `SELECT state FROM saga_runs
       WHERE due_at <= $1 AND (state->>'name', state->'version') IN (
         SELECT name, version FROM jsonb_to_recordset($2::jsonb) AS definitions(name text, version jsonb)
       )
       ORDER BY due_at LIMIT $3`,
      [now, JSON.stringify(versions), batchSize],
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

  async save(
    run: SagaInstance,
    lease?: SagaLease,
    transaction?: SagaTransaction,
    afterSave?: SagaAfterSave,
  ) {
    if (transaction && lease) {
      throw new Error('Cannot use a worker lease in a caller transaction');
    }

    const save = async (manager: EntityManager) => {
      if (lease) {
        await manager.query(
          'SELECT id FROM saga_runs WHERE id = $1 FOR UPDATE',
          [run.id],
        );
      }

      const updated = await this.update(manager, run, lease);

      if (updated) {
        await afterSave?.(manager);
      }

      return updated;
    };

    return !transaction && (lease || afterSave)
      ? this.source.transaction(save)
      : save(this.session(transaction));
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
