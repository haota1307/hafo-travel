import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  type OnModuleInit,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  CatalogIdDto,
  CatalogLocaleQueryDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  CancelCustomerBookingDto,
  BookingCustomerRequestParamsDto,
  CreateCustomerBookingDto,
  SubmitTourReviewDto,
  RequestCustomerBookingDepartureChangeDto,
  UpdateCustomerBookingContactDto,
  UpdateBookingPassengersDto,
} from '@common/interfaces/gateway/booking/reservation-request.dto';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { IdempotencyKey } from '@bff/common/decorators/idempotency-key.decorator';

@ApiTags('Customer bookings')
@Authorization({ secured: true })
@Controller('account/bookings')
export class CustomerBookingsController implements OnModuleInit {
  private bookings: BookingServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.bookings =
      this.bookingClient.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.listCustomerBookings,
      { locale, customerUserId: actor.userId },
      context,
    );
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.getCustomerBooking,
      { id, locale, customerUserId: actor.userId },
      context,
    );
  }

  @Post(':id/review')
  @Header('Cache-Control', 'no-store')
  submitReview(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body() { rating, comment, mediaIds }: SubmitTourReviewDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.submitTourReview,
      { id, locale, customerUserId: actor.userId, rating, comment, mediaIds },
      { processId },
    );
  }

  @Patch(':id/review')
  @Header('Cache-Control', 'no-store')
  updateReview(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body() { rating, comment, mediaIds }: SubmitTourReviewDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.updateTourReview,
      { id, locale, customerUserId: actor.userId, rating, comment, mediaIds },
      { processId },
    );
  }

  @Delete(':id/review')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  deleteReview(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.deleteTourReview,
      { id, locale, customerUserId: actor.userId },
      { processId },
    );
  }

  @Patch(':id/contact')
  @Header('Cache-Control', 'no-store')
  updateContact(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body() body: UpdateCustomerBookingContactDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.updateCustomerBookingContact,
      { ...body, id, locale, customerUserId: actor.userId },
      { processId },
    );
  }

  @Patch(':id/passengers')
  @Header('Cache-Control', 'no-store')
  updatePassengers(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body() body: UpdateBookingPassengersDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.updateCustomerBookingPassengers,
      { ...body, id, locale, customerUserId: actor.userId },
      { processId },
    );
  }

  @Post(':id/cancel')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  cancel(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body() { reason }: CancelCustomerBookingDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.cancelCustomerBooking,
      { id, locale, reason, customerUserId: actor.userId },
      { processId },
    );
  }

  @Post(':id/cancellation-request')
  @Header('Cache-Control', 'no-store')
  requestCancellation(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body() { reason }: CancelCustomerBookingDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.requestCustomerBookingCancellation,
      { id, locale, reason, customerUserId: actor.userId },
      { processId },
    );
  }

  @Get(':id/departure-change-options')
  @Header('Cache-Control', 'no-store')
  departureChangeOptions(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.getCustomerBookingDepartureChangeOptions,
      { id, locale, customerUserId: actor.userId },
      context,
    );
  }

  @Post(':id/departure-change-request')
  @Header('Cache-Control', 'no-store')
  requestDepartureChange(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body() body: RequestCustomerBookingDepartureChangeDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.requestCustomerBookingDepartureChange,
      { ...body, id, locale, customerUserId: actor.userId },
      { processId },
    );
  }

  @Post(':id/requests/:requestId/withdraw')
  @Header('Cache-Control', 'no-store')
  withdrawRequest(
    @Param() { id, requestId }: BookingCustomerRequestParamsDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.withdrawCustomerBookingRequest,
      { id, requestId, locale, customerUserId: actor.userId },
      { processId },
    );
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  create(
    @Body() body: CreateCustomerBookingDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException('Missing create idempotency key');
    }

    return requestGrpc(
      this.bookings.createCustomerBooking,
      { ...body, locale, customerUserId: actor.userId, idempotencyKey },
      { processId, retryOwned: true },
    ).pipe(
      map((result) => {
        if (result.outcome !== 'created') {
          response.status(200);
        }

        return {
          outcome: result.outcome,
          ...(result.booking ? { booking: result.booking } : {}),
          ...(result.quote ? { quote: result.quote } : {}),
        };
      }),
    );
  }
}
