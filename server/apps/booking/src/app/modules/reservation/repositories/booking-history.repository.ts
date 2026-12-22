import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import type { EntityManager } from 'typeorm';

import { bookingEditActions } from '@common/constants/audit/booking-edit';
import type {
  Booking,
  BookingHistory,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';

export async function listBookingHistory(manager: EntityManager, id: string) {
  const items = await manager.query<BookingHistory[]>(
    `SELECT id, action, actor_user_id AS "actorUserId",
       to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
       before_data::text AS "beforeJson", after_data::text AS "afterJson"
       FROM booking_history WHERE booking_id = $1 ORDER BY created_at, id`,
    [id],
  );

  return {
    items: items.map(({ beforeJson, ...item }) => ({
      ...item,
      ...(beforeJson ? { beforeJson } : {}),
    })),
  };
}

export async function recordEdit(
  manager: EntityManager,
  action: keyof typeof bookingEditActions,
  actorUserId: string,
  now: Date,
  before: Booking,
  after: Booking,
  processId?: string,
  customer = false,
) {
  const rules: Record<string, string> = bookingEditActions[action].fields;
  const fields = (Object.keys(rules) as (keyof Booking)[])
    .filter(
      (name) => !isDeepStrictEqual(before[name] ?? null, after[name] ?? null),
    )
    .map((name) => {
      if (rules[name] === 'changed') {
        return { name };
      }

      return {
        name,
        before: String(before[name]),
        after: String(after[name]),
      };
    });

  if (fields.length) {
    await recordBookingAudit(
      manager,
      {
        ...staffBookingAudit(actorUserId, now, processId),
        actor: { type: customer ? 'customer' : 'staff', userId: actorUserId },
      },
      action,
      { id: after.id, code: after.code },
      fields,
    );
  }
}

export async function recordHistory(
  manager: EntityManager,
  action: string,
  actorUserId: string,
  now: Date,
  before: Booking | null,
  after: Booking & { reason?: string },
) {
  const id = randomUUID();

  await manager.query(
    `INSERT INTO booking_history (id, booking_id, action, actor_user_id, created_at, before_data, after_data) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`,
    [
      id,
      after.id,
      action,
      actorUserId,
      now.toISOString(),
      before ? JSON.stringify(before) : null,
      JSON.stringify(after),
    ],
  );

  return id;
}
