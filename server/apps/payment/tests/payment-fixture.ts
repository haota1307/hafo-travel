import { PaymentAdjustmentService } from '@payment/transaction/services/payment-adjustment.service';
import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import { Metadata } from '@grpc/grpc-js';
import type { INestMicroservice } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { firstValueFrom } from 'rxjs';
import { DataSource, type MigrationInterface } from 'typeorm';

import { PostgresAuditModule } from '@common/audit-delivery/postgres.module';
import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import {
  PAYMENT_SERVICE_NAME,
  type CreatePaymentRequest,
  type Payment,
  type PaymentServiceClient,
  type SimulateTransferRequest,
} from '@common/interfaces/grpc/payment/v1/payment';
import { KafkaModule, type KafkaModuleOptions } from '@common/kafka';
import { PROCESS_ID_METADATA } from '@common/utils/rpc.util';

import { PaymentClock } from '@payment/common/payment-clock';
import { ProviderConfiguration } from '@payment/config/provider.configuration';
import { RefundModule } from '@payment/refund/refund.module';
import type { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';
import { PaymentEvents } from '@payment/transaction/payment-events';
import { PaymentSyncWorker } from '@payment/transaction/services/payment-sync.worker';
import { TransactionModule } from '@payment/transaction/transaction.module';

const migrations: (new () => MigrationInterface)[] = require('@payment/migrations');

const databaseUrl = process.env['PAYMENT_TEST_DATABASE_URL'];
export const describePayment = databaseUrl ? describe : describe.skip;

export function setPaymentTime(now: string | number) {
  jest.useFakeTimers({
    now: new Date(now),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
}

function freePort(): Promise<number> {
  const server = createServer();

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;

      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

export function createPaymentRequest(
  overrides: Partial<CreatePaymentRequest> = {},
): CreatePaymentRequest {
  return {
    referenceId: randomUUID(),
    collectionId: randomUUID(),
    idempotencyKey: randomUUID(),
    amount: 3_000_000,
    description: 'Đặt cọc',
    ...overrides,
  };
}

export class PaymentFixture {
  private readonly schema = `payment_test_${randomUUID().replaceAll('-', '')}`;
  private readonly root = new DataSource({
    type: 'postgres',
    url: databaseUrl,
  });
  private app: INestMicroservice;
  producerOptions: Partial<KafkaModuleOptions> = {};
  scheduledSync = false;
  clock?: PaymentClock;
  client: ClientGrpcProxy;
  rpc: PaymentServiceClient;

  constructor(
    private readonly env: NodeJS.ProcessEnv = {},
    private readonly kafka?: PaymentKafkaFixture,
  ) {}

  async start(mediaOptions = grpcOptions(GRPC_SERVICES.MEDIA_SERVICE)) {
    const provider = new ProviderConfiguration(this.env);

    if (!this.root.isInitialized) {
      await this.root.initialize();
      await this.root.query(`CREATE SCHEMA "${this.schema}"`);
    }

    const options = grpcOptions(GRPC_SERVICES.PAYMENT_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const builder = Test.createTestingModule({
      providers: this.scheduledSync ? [PaymentSyncWorker] : [],
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              PAYMENT_EXPIRY_MINUTES: 15,
              PROVIDER_CONFIG: provider,
              GRPC_SERV: { [GRPC_SERVICES.MEDIA_SERVICE]: mediaOptions },
            }),
          ],
        }),
        TypeOrmModule.forRoot({
          type: 'postgres',
          url: databaseUrl,
          autoLoadEntities: true,
          extra: { options: `-c search_path=${this.schema}` },
          migrations,
          migrationsRun: true,
          retryAttempts: 1,
        }),
        KafkaModule.forRoot({
          brokers: [],
          enabled: Boolean(this.kafka),
          mode: 'PRODUCER',
          ...this.kafka?.options(this.producerOptions),
          clientId: 'payment',
        }),
        ...(this.producerOptions.mode === 'BOTH'
          ? [PostgresAuditModule.forRoot('payment')]
          : []),
        TransactionModule,
        RefundModule,
      ],
    });

    if (this.kafka) {
      builder.overrideProvider(PaymentEvents).useValue(this.kafka.topics);
    }

    if (this.clock) {
      builder.overrideProvider(PaymentClock).useValue(this.clock);
    }

    const module = await builder.compile();

    this.app = module.createNestMicroservice<GrpcOptions>({
      ...options,
      logger: false,
    });
    this.app.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await this.app.listen();

    this.client = new ClientGrpcProxy(options.options);
    this.rpc =
      this.client.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  create(request: CreatePaymentRequest) {
    return firstValueFrom(this.rpc.createPayment(request));
  }

  get adjustments() {
    return this.app.get(PaymentAdjustmentService);
  }

  get postgres() {
    return this.app.get(DataSource);
  }

  get(paymentId: string) {
    return firstValueFrom(this.rpc.getPayment({ paymentId }));
  }

  transfer(
    payment: Payment,
    overrides: Partial<SimulateTransferRequest> = {},
  ): SimulateTransferRequest {
    if (!payment.bankTransfer) {
      throw new Error('Expected bank transfer details');
    }

    return {
      providerTransactionId: randomUUID(),
      bankCode: payment.bankTransfer.bankCode,
      accountNumber: payment.bankTransfer.accountNumber,
      amount: payment.amount,
      content: payment.paymentCode,
      occurredAt: new Date().toISOString(),
      ...overrides,
    };
  }

  receive(request: SimulateTransferRequest, processId: string = randomUUID()) {
    const metadata = new Metadata();

    metadata.set(PROCESS_ID_METADATA, processId);

    return firstValueFrom(this.rpc.simulateTransfer(request, metadata));
  }

  rejectIdempotencyWrites(reject: boolean) {
    return this.rejectWrites('payment_idempotency', reject);
  }

  rejectOutboxWrites(reject: boolean) {
    return this.rejectWrites('payment_outbox', reject);
  }

  async pendingAudit() {
    const rows = await this.root.query<{ event: AuditEvent }[]>(
      `SELECT event FROM "${this.schema}".audit_outbox`,
    );

    return rows.map(({ event }) => event);
  }

  async insertAuditWithoutTarget(eventId: string) {
    const event = {
      eventId,
      source: 'payment',
      processId: randomUUID(),
      schemaVersion: 1,
      action: 'payment.create',
      actor: { type: 'system' },
      occurredAt: new Date().toISOString(),
      changes: { details: { fields: [] } },
    };

    await this.root.query(
      `INSERT INTO "${this.schema}".audit_outbox (event_id, event) VALUES ($1, $2)`,
      [eventId, event],
    );
  }

  async auditFailure(eventId: string) {
    const [row] = await this.root.query<{ failure_code: string }[]>(
      `SELECT failure_code FROM "${this.schema}".audit_outbox
       WHERE event_id = $1 AND failed_at IS NOT NULL`,
      [eventId],
    );

    return row?.failure_code;
  }

  rejectAuditWrites(reject: boolean) {
    return this.rejectWrites('audit_outbox', reject);
  }

  async pendingEventIds() {
    const rows = await this.root.query<{ id: string }[]>(
      `SELECT id FROM "${this.schema}".payment_outbox`,
    );

    return rows.map(({ id }) => id);
  }

  private async rejectWrites(
    table: 'payment_idempotency' | 'payment_outbox' | 'audit_outbox',
    reject: boolean,
  ) {
    const change = reject
      ? 'ADD CONSTRAINT simulate_failure CHECK (false) NOT VALID'
      : 'DROP CONSTRAINT simulate_failure';

    await this.root.query(`ALTER TABLE "${this.schema}".${table} ${change}`);
  }

  async restart() {
    await this.stop();
    await this.start();
  }

  private async stop() {
    this.client?.close();
    await this.app?.close();
  }

  async close() {
    await this.stop();

    if (this.root.isInitialized) {
      await this.root.query(`DROP SCHEMA IF EXISTS "${this.schema}" CASCADE`);
      await this.root.destroy();
    }
  }
}
