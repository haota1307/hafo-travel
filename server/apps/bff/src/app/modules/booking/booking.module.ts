import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import { PublicToursController } from '@bff/booking/controllers/public-tours.controller';
import { ToursController } from '@bff/booking/controllers/tours.controller';

@Module({
  imports: [
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE)]),
  ],
  controllers: [ToursController, DeparturesController, PublicToursController],
})
export class BookingModule {}
