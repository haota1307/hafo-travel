import {
  HttpException,
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  AUDIT_SERVICE_NAME,
  type AuditServiceClient,
} from '@common/interfaces/grpc/audit/v1/audit';
import { OutboxWorker } from '@common/utils/outbox-worker.util';
import { requestGrpcData } from '@common/utils/rpc.util';

import {
  AuditOutboxRepository,
  type ClaimedAuditEvent,
} from '@identity/audit-outbox/repositories/audit-outbox.repository';

@Injectable()
export class AuditOutboxPublisher
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly worker = new OutboxWorker<ClaimedAuditEvent, void>({
    name: 'audit',
    logger: new Logger(AuditOutboxPublisher.name),
    claim: (now, lease) => this.repository.claim(now, lease),
    deliver: (entry) => this.deliver(entry),
    complete: (entry, _, now) => this.repository.acknowledge(entry, now),
    fail: (entry, failure, now) =>
      this.repository.recordFailure(entry, failure, now),
    classifyError: (error) => {
      const code =
        error instanceof HttpException
          ? error.getStatus()
          : 'acknowledgement_mismatch';

      return { code, permanent: code === 400 || code === 409 };
    },
    warnAtAttempt: 10,
  });
  private audit: AuditServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.AUDIT_SERVICE) private readonly client: ClientGrpc,
    private readonly repository: AuditOutboxRepository,
  ) {}

  async onModuleInit() {
    this.audit = this.client.getService<AuditServiceClient>(AUDIT_SERVICE_NAME);
    await this.repository.initialize();
  }

  onApplicationBootstrap() {
    this.worker.start();
  }

  onModuleDestroy() {
    return this.worker.stop();
  }

  runDue() {
    return this.worker.runDue();
  }

  private async deliver({ event, eventId }: ClaimedAuditEvent) {
    const result = await requestGrpcData(
      this.audit.appendAuditEvent,
      { event },
      { processId: event.processId },
    );

    if (result.eventId !== eventId) {
      throw new Error('Audit acknowledged a different event');
    }
  }
}
