import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { RedisModule } from '@common/configuration/redis.config';

import { DepartureNotificationsController } from '@bff/booking/controllers/departure-notifications.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import { DepartureReadinessController } from '@bff/booking/controllers/departure-readiness.controller';
import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import { BookingCustomersController } from '@bff/booking/controllers/booking-customers.controller';
import { SagasController } from '@bff/booking/controllers/sagas.controller';
import { BookingsController } from '@bff/booking/controllers/bookings.controller';
import { BookingOverviewController } from '@bff/booking/controllers/booking-overview.controller';
import { CustomerBookingPaymentsController } from '@bff/booking/controllers/customer-booking-payments.controller';
import { CartController as CustomerCartController } from '@bff/booking/controllers/cart.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { CustomerPaymentEventsController } from '@bff/booking/controllers/customer-payment-events.controller';
import { ReviewsController } from '@bff/booking/controllers/reviews.controller';
import { PublicToursController } from '@bff/booking/controllers/public-tours.controller';
import { ToursController } from '@bff/booking/controllers/tours.controller';
import { AgePoliciesController } from '@bff/booking/controllers/age-policies.controller';
import { DestinationsController } from '@bff/booking/controllers/destinations.controller';
import { MeetingPointsController } from '@bff/booking/controllers/meeting-points.controller';
import { CustomerPaymentEventsService } from '@bff/booking/services/customer-payment-events.service';
import { PaymentCreateController } from '@bff/payment/controllers/payment-create.controller';

@Module({
  imports: [
    RedisModule,
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
    ]),
  ],
  controllers: [
    ToursController,
    AgePoliciesController,
    DestinationsController,
    MeetingPointsController,
    DeparturesController,
    DepartureOperationsController,
    DepartureNotificationsController,
    DepartureReadinessController,
    PublicToursController,
    ReviewsController,
    BookingCustomersController,
    SagasController,
    BookingsController,
    BookingOverviewController,
    CustomerCartController,
    CustomerBookingsController,
    CustomerBookingPaymentsController,
    CustomerPaymentEventsController,
    PaymentCreateController,
  ],
  providers: [CustomerPaymentEventsService],
})
export class BookingModule {}
