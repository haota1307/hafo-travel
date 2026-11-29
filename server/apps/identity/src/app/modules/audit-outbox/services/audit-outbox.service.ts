import { randomUUID } from 'node:crypto';

import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';

import type { AuditAction } from '@common/constants/audit.constants';
import type {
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

@Injectable()
export class AuditOutboxService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly repository: AuditOutboxRepository,
  ) {}

  transact<T>(
    { actorUserId, processId }: AuditContext,
    write: (session: ClientSession) => Promise<AuditWrite<T>>,
  ) {
    if (!actorUserId?.trim()) {
      throw new BadRequestException('Missing authenticated audit actor');
    }

    const eventId = randomUUID();
    const correlationId = processId || getProcessId();

    return this.connection.transaction(
      async (session) => {
        const actor = await this.repository.getActor(actorUserId, session);
        const { value, event } = await write(session);

        if (event) {
          await this.repository.enqueue(
            {
              ...event,
              eventId,
              schemaVersion: 1,
              source: 'identity',
              occurredAt: new Date().toISOString(),
              actor: {
                userId: actorUserId,
                displayName: actor ? auditAccountName(actor) : undefined,
              },
              processId: correlationId,
            },
            session,
          );
        }

        return value;
      },
      {
        readPreference: 'primary',
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
      },
    );
  }
}
