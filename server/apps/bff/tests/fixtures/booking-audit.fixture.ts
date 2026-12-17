import { Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';

import { PostgresAuditModule } from '@common/audit-delivery/postgres.module';

import { auditKafkaModule } from '@bff/test/audit-kafka-fixture';

@Module({})
class DatabaseModule {}

export function createBookingDelivery(postgres: DataSource) {
  return Test.createTestingModule({
    imports: [
      {
        global: true,
        module: DatabaseModule,
        providers: [{ provide: DataSource, useValue: postgres }],
        exports: [DataSource],
      },
      auditKafkaModule('booking'),
      PostgresAuditModule.forRoot('booking'),
    ],
  }).compile();
}
