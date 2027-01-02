import { TourKnowledgePublisher } from '@booking/catalog/services/tour-knowledge.publisher';
import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { TourEntity } from '@common/entities/tour.entity';
import { TourLocaleEntity } from '@common/entities/tour-locale.entity';

import { CartController } from '@booking/catalog/controllers/cart.controller';
import { CartRepository } from '@booking/catalog/repositories/cart.repository';
import { CartService } from '@booking/catalog/services/cart.service';
import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { AgePolicyController } from '@booking/catalog/controllers/age-policy.controller';
import { DestinationController } from '@booking/catalog/controllers/destination.controller';
import { MeetingPointController } from '@booking/catalog/controllers/meeting-point.controller';
import { AgePolicyRepository } from '@booking/catalog/repositories/age-policy.repository';
import { DestinationRepository } from '@booking/catalog/repositories/destination.repository';
import { MeetingPointRepository } from '@booking/catalog/repositories/meeting-point.repository';
import { AgePolicyService } from '@booking/catalog/services/age-policy.service';
import { DestinationService } from '@booking/catalog/services/destination.service';
import { MeetingPointService } from '@booking/catalog/services/meeting-point.service';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import { BookingClock } from '@booking/common/booking-clock';

@Module({
  imports: [
    TypeOrmModule.forFeature([TourEntity, TourLocaleEntity]),
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.MEDIA_SERVICE)]),
  ],
  controllers: [
    CartController,
    CatalogController,
    AgePolicyController,
    DestinationController,
    MeetingPointController,
  ],
  providers: [
    TourKnowledgePublisher,
    AgePolicyRepository,
    DestinationRepository,
    MeetingPointRepository,
    AgePolicyService,
    DestinationService,
    MeetingPointService,
    CartService,
    CartRepository,
    CatalogRepository,
    CatalogService,
    TourMediaService,
    BookingClock,
  ],
})
export class CatalogModule {}
