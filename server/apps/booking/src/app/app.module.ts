import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { TypeOrmProviders } from '@common/configuration/type-orm.config';

import { CatalogModule } from '@booking/catalog/catalog.module';
import { CheckoutModule } from '@booking/checkout/checkout.module';
import { CONFIGURATION } from '@booking/config';
import { DepartureModule } from '@booking/departure/departure.module';
import { InquiryModule } from '@booking/inquiry/inquiry.module';
import { ReservationModule } from '@booking/reservation/reservation.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    TypeOrmProviders,
    CatalogModule,
    CheckoutModule,
    DepartureModule,
    InquiryModule,
    ReservationModule,
  ],
})
export class AppModule {}
