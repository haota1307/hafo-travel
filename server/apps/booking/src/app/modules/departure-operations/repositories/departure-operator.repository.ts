import { randomUUID } from 'node:crypto';
import type { EntityManager } from 'typeorm';
import {
  enqueueNotification,
  nextNotificationVersion,
} from '@common/notification-delivery/postgres';
import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { BookingClock } from '@booking/common/booking-clock';
import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import { appendDepartureOperationHistory } from '@booking/departure-operations/repositories/departure-operation-history.repository';
import { departureCode } from '@booking/departure/repositories/departure.expression';

type Operator = { id: string; name: string };

@Injectable()
export class DepartureOperatorRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
  ) {}

  update(
    id: string,
    operator: Operator | null,
    actorUserId: string,
    processId?: string,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const [current] = await manager.query<
        {
          code: string;
          operatorId: string | null;
          operatorName: string | null;
        }[]
      >(
        `SELECT ${departureCode} AS code,
                operator_id AS "operatorId", operator_name AS "operatorName"
         FROM departures AS departure
         WHERE id = $1 AND deleted_at IS NULL
         FOR UPDATE`,
        [id],
      );

      if (!current) {
        throw new NotFoundException('Departure not found');
      }
      if (current.operatorId === (operator?.id ?? null)) {
        return;
      }

      const occurredAt = this.clock.now();

      await manager.query(
        'UPDATE departures SET operator_id = $2, operator_name = $3 WHERE id = $1',
        [id, operator?.id ?? null, operator?.name ?? null],
      );
      await notifyDepartureAssignment(
        manager,
        id,
        current.code,
        occurredAt,
        actorUserId,
        operator ? 'ASSIGN' : 'UNASSIGN',
        processId,
        operator?.id,
      );
      await appendDepartureOperationHistory(manager, {
        departureId: id,
        actorUserId,
        occurredAt,
        action: 'operator_changed',
        details: {
          before: current.operatorId
            ? { id: current.operatorId, name: current.operatorName }
            : null,
          after: operator,
        },
      });
      await recordBookingAudit(
        manager,
        staffBookingAudit(actorUserId, occurredAt, processId),
        'departure.assign_operator',
        { id, code: current.code },
        [
          {
            name: 'operatorId',
            before: current.operatorId ?? undefined,
            after: operator?.id,
          },
        ],
      );
    });
  }
}

export async function notifyDepartureAssignment(
  manager: EntityManager,
  id: string,
  code: string,
  now: Date,
  actorUserId: string,
  action: 'ASSIGN' | 'UNASSIGN' | 'COMPLETE',
  processId?: string,
  assigneeUserId?: string,
) {
  await enqueueNotification(
    manager,
    {
      type:
        action === 'ASSIGN'
          ? 'DEPARTURE_ASSIGNED'
          : action === 'UNASSIGN'
            ? 'DEPARTURE_UNASSIGNED'
            : 'DEPARTURE_COMPLETED',
      priority: 'NORMAL',
      occurredAt: now.toISOString(),
      occurrenceId: randomUUID(),
      actorUserId,
      assigneeUserId,
      target: { kind: 'DEPARTURE', id },
      data: { departureCode: code },
      work: {
        key: 'departure:' + id,
        version: await nextNotificationVersion(manager),
        action,
      },
    },
    processId,
  );
}
