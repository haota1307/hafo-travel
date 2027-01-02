import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { PostgresAuditModule } from '@common/audit-delivery/postgres.module';
import { NotificationOutboxModule } from '@common/notification-delivery/postgres.module';
import { KafkaModule } from '@common/kafka';
import { TypeOrmProviders } from '@common/configuration/type-orm.config';

import { CatalogModule } from '@booking/catalog/catalog.module';
import { CheckoutModule } from '@booking/checkout/checkout.module';
import { CONFIGURATION } from '@booking/config';
import { DepartureOperationsModule } from '@booking/departure-operations/departure-operations.module';
import { DepartureModule } from '@booking/departure/departure.module';
import { InquiryModule } from '@booking/inquiry/inquiry.module';
import { ReservationModule } from '@booking/reservation/reservation.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    TypeOrmProviders,
    KafkaModule.forRoot({
      ...CONFIGURATION.KAFKA_CONFIG,
      startPosition: 'EARLIEST',
      consumeReplay: true,
    }),
    PostgresAuditModule.forRoot('booking'),
    NotificationOutboxModule,
    CatalogModule,
    CheckoutModule,
    DepartureModule,
    DepartureOperationsModule,
    InquiryModule,
    ReservationModule,
  ],
})
export class AppModule {}
