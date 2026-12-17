import { randomUUID } from 'node:crypto';

import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';

import { auditFields } from '@common/audit-delivery/fields';
import type { AuditAction } from '@common/constants/audit.constants';
import type {
  AuditActor,
  AuditField,
  AuditChanges,
  AuditTarget,
} from '@common/interfaces/grpc/audit/v1/audit';
import { getProcessId } from '@common/utils/string.util';

import { auditAccountName } from '@identity/audit-outbox/mappers/audit-changes.mapper';
import { AuditOutboxRepository } from '@identity/audit-outbox/repositories/audit-outbox.repository';

export type AuditContext = {
  actorUserId?: string;
  processId?: string;
};

export type AuditMutation = {
  action: AuditAction;
  target: AuditTarget;
  changes: AuditChanges;
};

export type AuditWrite<T> = {
  value: T;
  event?: AuditMutation;
};

export function auditMutation(
  action: AuditAction,
  target: AuditTarget,
  fields: AuditField[] = [],
): AuditMutation {
  return {
    action,
    target,
    changes: { details: { fields: auditFields(action, fields) } },
  };
}

@Injectable()
export class AuditOutboxService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly repository: AuditOutboxRepository,
  ) {}

  transact<T>(
    context: AuditContext,
    write: (session: ClientSession) => Promise<AuditWrite<T>>,
  ) {
    return this.transactBatch(context, async (session) => {
      const { value, event } = await write(session);

      return { value, events: event ? [event] : [] };
    });
  }

  transactBatch<T>(
    { actorUserId, processId }: AuditContext,
    write: (session: ClientSession) => Promise<{
      value: T;
      events: AuditMutation[];
    }>,
  ) {
    if (!actorUserId?.trim()) {
      throw new BadRequestException('Missing authenticated audit actor');
    }

    return this.transaction(async (session) => {
      const actor = await this.repository.getActor(actorUserId, session);
      const { value, events } = await write(session);

      if (events.length) {
        const auditActor = {
          userId: actorUserId,
          type: actor?.type,
          displayName: actor ? auditAccountName(actor) : undefined,
        };

        await this.record(session, auditActor, processId, ...events);
      }

      return value;
    });
  }

  async record(
    session: ClientSession,
    actor: AuditActor,
    processId: string | undefined,
    ...events: AuditMutation[]
  ) {
    const occurredAt = new Date().toISOString();
    const correlationId = processId || getProcessId();

    await this.repository.enqueueMany(
      events.map((event) => ({
        ...event,
        eventId: randomUUID(),
        schemaVersion: 1,
        source: 'identity',
        occurredAt,
        actor,
        processId: correlationId,
      })),
      session,
    );
  }

  transaction<T>(write: (session: ClientSession) => Promise<T>) {
    return this.connection.transaction(write, {
      readPreference: 'primary',
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    });
  }
}
