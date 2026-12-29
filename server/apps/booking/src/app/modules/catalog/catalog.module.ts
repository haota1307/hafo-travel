import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { TourEntity } from '@common/entities/tour.entity';
import { TourLocaleEntity } from '@common/entities/tour-locale.entity';

import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { DestinationController } from '@booking/catalog/controllers/destination.controller';
import { DestinationRepository } from '@booking/catalog/repositories/destination.repository';
import { DestinationService } from '@booking/catalog/services/destination.service';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import { BookingClock } from '@booking/common/booking-clock';

@Module({
  imports: [
    TypeOrmModule.forFeature([TourEntity, TourLocaleEntity]),
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.MEDIA_SERVICE)]),
  ],
  controllers: [CatalogController, DestinationController],
  providers: [
    DestinationRepository,
    DestinationService,
    CatalogRepository,
    CatalogService,
    TourMediaService,
    BookingClock,
  ],
})
export class CatalogModule {}
