import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { EntityManager } from 'typeorm';

import {
  fingerprintCreateInput,
  IDEMPOTENCY_CONFLICT,
  IDEMPOTENCY_IN_PROGRESS,
} from '@common/utils/create-idempotency.util';

export type CreateScope = {
  operation: string;
  actorId?: string;
  key?: string;
};

export type CreateOptions = {
  replayOnly?: boolean;
  onReplay?: () => void;
  onWriteError?: () => void;
};

export async function runIdempotentCreate<TResult>(
  manager: EntityManager,
  { operation, actorId = '', key }: CreateScope,
  input: object,
  create: (transaction: EntityManager) => Promise<TResult>,
  options: CreateOptions = {},
): Promise<TResult> {
  if (key === undefined) {
    if (options.replayOnly) {
      throw new BadRequestException('Missing create idempotency key');
    }

    return create(manager);
  }
  if (!isUUID(key, '4') || actorId.length > 128) {
    throw new BadRequestException('Invalid create idempotency scope');
  }

  const scope = [operation, actorId, key.toLowerCase()];
  const fingerprint = fingerprintCreateInput(input);

  return manager.transaction(async (transaction) => {
    const [{ inputLocked, scopeLocked }] = await transaction.query<
      [{ inputLocked: boolean; scopeLocked: boolean }]
    >(
      `WITH input_lock AS MATERIALIZED (
        SELECT pg_try_advisory_xact_lock(hashtextextended($1, 849019082)) AS locked
       )
       SELECT locked AS "inputLocked",
        CASE WHEN locked THEN pg_try_advisory_xact_lock(hashtextextended($2, 849019083))
         ELSE false END AS "scopeLocked"
       FROM input_lock`,
      [JSON.stringify([...scope, fingerprint]), JSON.stringify(scope)],
    );

    if (!inputLocked) {
      throw new ConflictException(IDEMPOTENCY_IN_PROGRESS);
    }
    if (!scopeLocked) {
      throw new ConflictException(IDEMPOTENCY_CONFLICT);
    }

    const [existing] = await transaction.query<
      {
        fingerprint: string;
        response: TResult;
      }[]
    >(
      `SELECT fingerprint, response FROM create_idempotency
       WHERE operation = $1 AND actor_id = $2 AND key = $3
        AND expires_at > statement_timestamp()`,
      scope,
    );

    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new ConflictException(IDEMPOTENCY_CONFLICT);
      }

      options.onReplay?.();

      return existing.response;
    }
    if (options.replayOnly) {
      throw new NotFoundException('No saved create result');
    }

    try {
      const response = await create(transaction);

      await transaction.query(
        `INSERT INTO create_idempotency (operation, actor_id, key, fingerprint, response, expires_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, statement_timestamp() + interval '24 hours')
       ON CONFLICT (operation, actor_id, key) DO UPDATE SET
        fingerprint = EXCLUDED.fingerprint, response = EXCLUDED.response,
        expires_at = EXCLUDED.expires_at`,
        [...scope, fingerprint, JSON.stringify(response)],
      );
      await transaction.query(
        `DELETE FROM create_idempotency WHERE (operation, actor_id, key) IN (
        SELECT operation, actor_id, key FROM create_idempotency
        WHERE expires_at <= statement_timestamp()
        ORDER BY expires_at LIMIT 25 FOR UPDATE SKIP LOCKED
      )`,
      );

      return response;
    } catch (error) {
      options.onWriteError?.();

      throw error;
    }
  });
}
