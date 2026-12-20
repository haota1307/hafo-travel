import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import {
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { ClientGrpcProxy } from '@nestjs/microservices';
import { MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { AuditModule } from '@audit/audit.module';
import { AuditController } from '@bff/audit/controllers/audit.controller';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';
import type { ResponseDto } from '@common/interfaces/gateway/response.interface';
import type { ListAuditEventsResponse } from '@common/interfaces/grpc/audit/v1/audit';
import {
  auditKafka,
  auditKafkaModule,
  createAuditTopics,
} from '@bff/test/audit-kafka-fixture';

import { dropOutboxTestDatabases } from '@bff/test/outbox-mongo-fixture';

export async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });

  return port;
}

export class AuditHistoryFixture {
  private readonly dbName = `audit_outbox_test_${randomUUID()}_history`;
  private audit: INestMicroservice;
  private auditClient: ClientGrpcProxy;
  private bff: INestApplication;

  constructor(private readonly mongoUri: string) {}

  async startService() {
    await createAuditTopics();
    const endpoint = { host: '127.0.0.1', port: await freePort() };
    const auditOptions = grpcOptions(GRPC_SERVICES.AUDIT_SERVICE, endpoint);
    const auditModule = await Test.createTestingModule({
      imports: [
        auditKafkaModule('audit'),
        MongooseModule.forRoot(this.mongoUri, { dbName: this.dbName }),
        AuditModule,
      ],
    }).compile();
    this.audit = auditModule.createNestMicroservice({
      ...auditOptions,
      logger: false,
    });
    this.audit.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await this.audit.listen();

    this.auditClient = new ClientGrpcProxy(auditOptions.options);

    return this.auditClient;
  }

  async start() {
    await this.startService();

    const bffModule = await Test.createTestingModule({
      controllers: [AuditController],
      providers: [
        { provide: GRPC_SERVICES.AUDIT_SERVICE, useValue: this.auditClient },
      ],
    }).compile();
    this.bff = bffModule.createNestApplication({ logger: false });
    this.bff.setGlobalPrefix('api');
    this.bff.useGlobalPipes(new ValidationPipe({ transform: true }));
    this.bff.useGlobalInterceptors(new HttpResponseInterceptor());
    await this.bff.listen(0, '127.0.0.1');
  }

  async events(search: string, module?: string) {
    const url = new URL('/api/audit/events', await this.bff.getUrl());
    url.searchParams.set('search', search);

    if (module) {
      url.searchParams.set('modules', module);
    }

    const response = await fetch(url);
    expect(response.status).toBe(200);
    const result =
      (await response.json()) as ResponseDto<ListAuditEventsResponse>;

    return result.data?.events ?? [];
  }

  async close() {
    await this.bff?.close();
    this.auditClient?.close();
    await this.audit?.close();
    await auditKafka.close();
    await dropOutboxTestDatabases(this.mongoUri, [this.dbName]);
  }
}
