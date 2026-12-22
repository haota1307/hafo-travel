import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import { BookingCustomersController } from '@bff/booking/controllers/booking-customers.controller';
import { BookingsController } from '@bff/booking/controllers/bookings.controller';
import { BookingOverviewController } from '@bff/booking/controllers/booking-overview.controller';
import { CustomerBookingPaymentsController } from '@bff/booking/controllers/customer-booking-payments.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { PublicToursController } from '@bff/booking/controllers/public-tours.controller';
import { ToursController } from '@bff/booking/controllers/tours.controller';
import { PaymentCreateController } from '@bff/payment/controllers/payment-create.controller';

@Module({
  imports: [
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
    ]),
  ],
  controllers: [
    ToursController,
    DeparturesController,
    PublicToursController,
    BookingCustomersController,
    BookingsController,
    BookingOverviewController,
    CustomerBookingsController,
    CustomerBookingPaymentsController,
    PaymentCreateController,
  ],
})
export class BookingModule {}
