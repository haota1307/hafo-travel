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
import type { AuditOutbox } from '@common/schemas/audit-outbox.schema';
import { requestGrpcData } from '@common/utils/rpc.util';

import { AuditOutboxRepository } from '@identity/audit-outbox/repositories/audit-outbox.repository';

const POLL_INTERVAL_MS = 1000;
const MAX_RETRY_DELAY_MS = 60_000;
const BATCH_SIZE = 20;

@Injectable()
export class AuditOutboxPublisher
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(AuditOutboxPublisher.name);
  private audit: AuditServiceClient;
  private timer?: NodeJS.Timeout;
  private pending?: Promise<void>;
  private stopping = false;

  constructor(
    @Inject(GRPC_SERVICES.AUDIT_SERVICE) private readonly client: ClientGrpc,
    private readonly repository: AuditOutboxRepository,
  ) {}

  async onModuleInit() {
    this.audit = this.client.getService<AuditServiceClient>(AUDIT_SERVICE_NAME);
    await this.repository.initialize();
  }

  onApplicationBootstrap() {
    this.schedule();
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.pending;
  }

  private schedule() {
    if (this.stopping) {
      return;
    }

    this.timer = setTimeout(() => {
      this.pending = this.publishDue()
        .catch(() => this.logger.error('Could not process the audit outbox'))
        .finally(() => this.schedule());
    }, POLL_INTERVAL_MS).unref();
  }

  private async publishDue() {
    const entries = await this.repository.getDue(new Date(), BATCH_SIZE);

    for (const entry of entries) {
      if (this.stopping) {
        break;
      }

      await this.publish(entry);
    }
  }

  private async publish({ event, eventId, attempts }: AuditOutbox) {
    try {
      const result = await requestGrpcData(
        this.audit.appendAuditEvent,
        { event },
        { processId: event.processId },
      );

      if (result.eventId !== eventId) {
        throw new Error('Audit acknowledged a different event');
      }
    } catch (error) {
      if (
        error instanceof HttpException &&
        [400, 409].includes(error.getStatus())
      ) {
        await this.repository.markFailed(eventId);
        this.logger.error(`Audit rejected event ${eventId}`);

        return;
      }

      const delay = Math.min(
        POLL_INTERVAL_MS * 2 ** attempts,
        MAX_RETRY_DELAY_MS,
      );
      await this.repository.retry(eventId, new Date(Date.now() + delay));

      return;
    }

    await this.repository.acknowledge(eventId);
  }
}
