import { randomUUID } from 'node:crypto';

import type { EntityManager } from 'typeorm';

import type { DepartureOperationHistoryEntry } from '@common/interfaces/grpc/booking/v1/booking';

type DepartureOperationHistoryWrite = {
  departureId: string;
  occurredAt: Date;
  actorUserId?: string;
  action: string;
  details?: Record<string, unknown>;
};

export async function appendDepartureOperationHistory(
  manager: EntityManager,
  {
    departureId,
    occurredAt,
    actorUserId,
    action,
    details = {},
  }: DepartureOperationHistoryWrite,
) {
  await manager.query(
    `INSERT INTO departure_operation_history
      (id, departure_id, occurred_at, actor_user_id, action, details)
      VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      randomUUID(),
      departureId,
      occurredAt,
      actorUserId ?? null,
      action,
      JSON.stringify(details),
    ],
  );
}

export async function listDepartureOperationHistory(
  manager: EntityManager,
  departureId: string,
) {
  const rows = await manager.query<
    (Omit<DepartureOperationHistoryEntry, 'occurredAt' | 'actorUserId'> & {
      occurredAt: Date;
      actorUserId: string | null;
    })[]
  >(
    `SELECT id, occurred_at AS "occurredAt", actor_user_id AS "actorUserId",
       action, details::text AS "detailsJson"
       FROM departure_operation_history
       WHERE departure_id = $1
       ORDER BY occurred_at DESC, id DESC`,
    [departureId],
  );

  return rows.map(({ occurredAt, actorUserId, ...row }) => ({
    ...row,
    occurredAt: occurredAt.toISOString(),
    actorUserId: actorUserId ?? undefined,
  }));
}
