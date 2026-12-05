import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { TourLocaleEntity } from '@booking/catalog/entities/tour-locale.entity';
import { TourEntity } from '@booking/catalog/entities/tour.entity';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([TourEntity, TourLocaleEntity]),
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.MEDIA_SERVICE)]),
  ],
  controllers: [CatalogController],
  providers: [CatalogRepository, CatalogService, TourMediaService],
})
export class CatalogModule {}
