import {
  Body,
  Controller,
  Get,
  ForbiddenException,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { CatalogIdDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  BookingDuplicateDto,
  BookingContactDto,
  BookingCustomerRequestParamsDto,
  BookingListDto,
  BookingPriceDto,
  CatalogLocaleQueryDto,
  CreateBookingDto,
  ConfirmBookingDto,
  CancelBookingDto,
  ExtendBookingHoldDto,
  UpdateBookingPassengersDto,
  UpdateBookingCountsDto,
  ChangeBookingDepartureDto,
  ResolveBookingCancellationRequestDto,
} from '@common/interfaces/gateway/booking/reservation-request.dto';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
  type Booking,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { IdempotencyKey } from '@bff/common/decorators/idempotency-key.decorator';

function canReadPayments(actor: AuthenticatedActor) {
  return [
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_GET_ALL,
    PERMISSION.UI_DASHBOARD_PAYMENTS,
    PERMISSION.PAYMENT_READ,
  ].every((permission) => actor.permissions.includes(permission));
}

function withoutPayments(booking: Booking) {
  return {
    ...booking,
    paidVnd: undefined,
    refundedVnd: undefined,
    retainedVnd: undefined,
    remainingVnd: undefined,
    refundableVnd: undefined,
    paymentStatus: undefined,
    refundStatus: undefined,
  };
}

function bookingResponse(actor: AuthenticatedActor) {
  const canReadAttendance = [
    PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
    PERMISSION.DEPARTURE_OPERATION_GET_ALL,
    PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
  ].every((permission) => actor.permissions.includes(permission));

  return map((booking: Booking) => {
    const result = canReadPayments(actor) ? booking : withoutPayments(booking);

    if (canReadAttendance) {
      return result;
    }

    return {
      ...result,
      passengers: result.passengers.map((passenger) => ({
        ...passenger,
        attendanceStatus: undefined,
      })),
    };
  });
}

function historySnapshot(snapshot: string) {
  return JSON.stringify(withoutPayments(JSON.parse(snapshot) as Booking));
}

@ApiTags('Bookings')
@Authorization({ secured: true })
@Controller('bookings')
export class BookingsController implements OnModuleInit {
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
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_GET_ALL])
  @Header('Cache-Control', 'no-store')
  list(
    @Query() query: BookingListDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    if (query.inquiryId) {
      this.requireInquiryRead(actor);
    }
    if (
      (query.paymentStatus ||
        query.refundStatus ||
        query.sortBy === 'paymentStatus') &&
      !canReadPayments(actor)
    ) {
      throw new ForbiddenException('Permission denied');
    }

    return requestGrpcRead(this.bookings.listBookings, query, context).pipe(
      map((result) =>
        canReadPayments(actor)
          ? result
          : { ...result, items: result.items.map(withoutPayments) },
      ),
    );
  }

  @Get('departures')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_CREATE])
  @Header('Cache-Control', 'no-store')
  departures(
    @Query() query: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.listBookingDepartures,
      {
        ...query,
        canConfirm: actor.permissions.includes(PERMISSION.BOOKING_CONFIRM),
      },
      context,
    );
  }

  @Get('duplicates')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_CREATE])
  @Header('Cache-Control', 'no-store')
  duplicates(
    @Query() query: BookingDuplicateDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.checkBookingDuplicates,
      query,
      context,
    );
  }

  @Get(':id/change-departure-options')
  @Permissions([
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_CHANGE_DEPARTURE,
  ])
  @Header('Cache-Control', 'no-store')
  changeDepartureOptions(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.getBookingChangeDepartureOptions,
      { id, locale },
      context,
    );
  }

  @Post(':id/change-departure')
  @Permissions([
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_CHANGE_DEPARTURE,
  ])
  changeDeparture(
    @Param() { id }: CatalogIdDto,
    @Body() body: ChangeBookingDepartureDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.changeBookingDeparture,
      { ...body, id, locale, actorUserId: actor.userId },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Post(':id/contact')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_UPDATE])
  updateContact(
    @Param() { id }: CatalogIdDto,
    @Body() body: BookingContactDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.updateBookingContact,
      { ...body, id, locale, actorUserId: actor.userId },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Get(':id/history')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_GET_ALL])
  @Header('Cache-Control', 'no-store')
  history(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.getBookingHistory,
      { id, locale },
      context,
    ).pipe(
      map((result) =>
        canReadPayments(actor)
          ? result
          : {
              ...result,
              items: result.items.map((entry) => ({
                ...entry,
                ...(entry.beforeJson && {
                  beforeJson: historySnapshot(entry.beforeJson),
                }),
                afterJson: historySnapshot(entry.afterJson),
              })),
            },
      ),
    );
  }

  @Get(':id')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_GET_ALL])
  @Header('Cache-Control', 'no-store')
  get(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.getBooking,
      { id, locale },
      context,
    ).pipe(bookingResponse(actor));
  }

  @Post(':id/adjust-price')
  @Permissions([
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_ADJUST_PRICE,
  ])
  adjustPrice(
    @Param() { id }: CatalogIdDto,
    @Body() body: BookingPriceDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.adjustBookingPrice,
      { ...body, id, locale, actorUserId: actor.userId },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Post(':id/cancel')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_CANCEL])
  cancel(
    @Param() { id }: CatalogIdDto,
    @Body() body: CancelBookingDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    if (body.expectedPaidVnd !== undefined && !canReadPayments(actor)) {
      throw new ForbiddenException('Permission denied');
    }

    return requestGrpc(
      this.bookings.cancelBooking,
      { ...body, id, locale, actorUserId: actor.userId },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Post(':id/confirm')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_CONFIRM])
  confirm(
    @Param() { id }: CatalogIdDto,
    @Body() body: ConfirmBookingDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.confirmBooking,
      { id, locale, actorUserId: actor.userId, note: body.note },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Post(':id/cancellation-requests/:requestId/resolve')
  @Permissions([
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_GET_ALL,
    PERMISSION.BOOKING_CANCEL,
  ])
  resolveCancellationRequest(
    @Param() { id, requestId }: BookingCustomerRequestParamsDto,
    @Body() body: ResolveBookingCancellationRequestDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.resolveBookingCancellationRequest,
      { ...body, id, requestId, locale, actorUserId: actor.userId },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Post(':id/departure-change-requests/:requestId/resolve')
  @Permissions([
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_GET_ALL,
    PERMISSION.BOOKING_CHANGE_DEPARTURE,
  ])
  resolveDepartureChangeRequest(
    @Param() { id, requestId }: BookingCustomerRequestParamsDto,
    @Body() body: ResolveBookingCancellationRequestDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.resolveBookingDepartureChangeRequest,
      { ...body, id, requestId, locale, actorUserId: actor.userId },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Post(':id/extend-hold')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_UPDATE])
  extendHold(
    @Param() { id }: CatalogIdDto,
    @Body() body: ExtendBookingHoldDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.extendBookingHold,
      {
        id,
        locale,
        actorUserId: actor.userId,
        holdExpiresAt: body.holdExpiresAt,
      },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Get(':id/count-options')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_UPDATE])
  @Header('Cache-Control', 'no-store')
  countOptions(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.getBookingCountOptions,
      { id, locale },
      context,
    );
  }

  @Patch(':id/counts')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_UPDATE])
  updateCounts(
    @Param() { id }: CatalogIdDto,
    @Body() body: UpdateBookingCountsDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.updateBookingCounts,
      { ...body, id, locale, actorUserId: actor.userId },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Patch(':id/passengers')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_UPDATE])
  updatePassengers(
    @Param() { id }: CatalogIdDto,
    @Body() body: UpdateBookingPassengersDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.updateBookingPassengers,
      {
        id,
        locale,
        passengers: body.passengers,
        actorUserId: actor.userId,
        removalConfirmation: body.confirmedPresentPassengerIds?.length
          ? { passengerIds: body.confirmedPresentPassengerIds }
          : undefined,
      },
      { processId },
    ).pipe(bookingResponse(actor));
  }

  @Post()
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_CREATE])
  create(
    @Body() body: CreateBookingDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    if (
      [
        body.discountVnd,
        body.surchargeVnd,
        body.discountReason,
        body.surchargeReason,
      ].some((value) => value !== undefined) &&
      !actor.permissions.includes(PERMISSION.BOOKING_ADJUST_PRICE)
    ) {
      throw new ForbiddenException('Permission denied');
    }

    if (body.inquiryId) {
      this.requireInquiryRead(actor);

      if (
        ![PERMISSION.TOUR_GET_ALL, PERMISSION.DEPARTURE_GET_ALL].every(
          (permission) => actor.permissions.includes(permission),
        )
      ) {
        throw new ForbiddenException('Permission denied');
      }
    }

    return requestGrpc(
      this.bookings.createBooking,
      {
        ...body,
        passengers: body.passengers ?? [],
        locale,
        actorUserId: actor.userId,
        idempotencyKey,
        canConfirm: actor.permissions.includes(PERMISSION.BOOKING_CONFIRM),
      },
      { processId, retryOwned: Boolean(idempotencyKey) },
    ).pipe(bookingResponse(actor));
  }

  private requireInquiryRead(actor: AuthenticatedActor) {
    if (
      ![PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_GET_ALL].every(
        (permission) => actor.permissions.includes(permission),
      )
    ) {
      throw new ForbiddenException('Permission denied');
    }
  }
}
