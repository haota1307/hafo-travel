import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { isIn } from 'class-validator';

import { CUSTOMER_BOOKING_CANCELLATION_REASONS } from '@common/constants/booking.constants';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import type {
  BookingIdRequest,
  CustomerBookingIdRequest,
  ConfirmBookingRequest,
  CancelBookingRequest,
  CancelCustomerBookingRequest,
  RequestCustomerBookingCancellationRequest,
  RequestCustomerBookingDepartureChangeInput,
  ResolveBookingCancellationRequestInput,
  WithdrawCustomerBookingRequestInput,
  ChangeBookingDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  requireTourLocale,
  requireBookingId,
} from '@booking/common/booking.validation';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import {
  requestBookingCancellation,
  requestBookingDepartureChange,
  resolveBookingCancellationRequest,
  resolveBookingDepartureRequest,
  withdrawBookingCustomerRequest,
} from '@booking/reservation/repositories/booking-customer-requests';
import { ReservationReadRepository } from '@booking/reservation/repositories/reservation-read.repository';
import { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';
import { BookingPaymentSyncService } from '@booking/reservation/services/booking-payment-sync.service';
import {
  requireBookingNote,
  requireBookingUserId,
  requireCustomerBooking,
} from '@booking/reservation/validators/booking-input';

function requireRequestResolution(
  request: ResolveBookingCancellationRequestInput,
) {
  const { actorUserId, decision } = request;
  const reason = request.reason?.trim();

  requireBookingUserId(actorUserId);

  if (
    !reason ||
    reason.length > 5000 ||
    (decision !== 'approved' && decision !== 'rejected')
  ) {
    throw new BadRequestException('BOOKING_INVALID_INPUT');
  }

  return {
    id: requireBookingId(request.id),
    requestId: requireBookingId(request.requestId),
    locale: requireTourLocale(request.locale),
    actorUserId,
    decision,
    reason,
  } as const;
}

@Injectable()
export class BookingChangeService {
  constructor(
    private readonly bookings: ReservationRepository,
    private readonly queries: ReservationReadRepository,
    private readonly sync: BookingPaymentSyncService,
    @Optional() private readonly payments?: BookingPaymentService,
  ) {}

  private async checkCancellation(
    id: string,
    expectedPaidVnd: number | undefined,
    context: GrpcCallContext,
  ) {
    if (!this.payments) {
      throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
    }

    await this.payments.checkCancellation(id, expectedPaidVnd, context);
  }

  async cancelCustomerBooking(
    { id, locale, reason, customerUserId }: CancelCustomerBookingRequest,
    context: GrpcCallContext,
  ) {
    if (!isIn(reason, CUSTOMER_BOOKING_CANCELLATION_REASONS)) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    const bookingId = requireBookingId(id);

    await this.sync.booking(
      this.bookings.cancelCustomer(
        {
          id: bookingId,
          locale: requireTourLocale(locale),
          customerUserId: requireBookingUserId(customerUserId),
          reason,
        },
        context,
        () => this.checkCancellation(bookingId, 0, context),
      ),
      context,
    );

    return {};
  }

  async requestCustomerBookingCancellation(
    request: RequestCustomerBookingCancellationRequest,
    context: GrpcCallContext,
  ) {
    const { id, locale, customerUserId } = requireCustomerBooking(request);

    if (!isIn(request.reason, CUSTOMER_BOOKING_CANCELLATION_REASONS)) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    await this.sync.revisions(
      requestBookingCancellation(
        this.bookings,
        { id, locale, customerUserId, reason: request.reason },
        context,
      ),
      context,
      id,
    );

    return this.queries.getCustomerBooking(id, locale, customerUserId, context);
  }

  customerDepartureChangeOptions(
    { id, locale, customerUserId }: CustomerBookingIdRequest,
    context: GrpcCallContext,
  ) {
    return this.queries.customerDepartureChangeOptions(
      requireBookingId(id),
      requireTourLocale(locale),
      requireBookingUserId(customerUserId),
      context,
    );
  }

  async requestCustomerBookingDepartureChange(
    request: RequestCustomerBookingDepartureChangeInput,
    context: GrpcCallContext,
  ) {
    const { id, locale, customerUserId } = requireCustomerBooking(request);

    if (
      request.expectedTotalVnd === undefined ||
      request.expectedTotalVnd < 0 ||
      !Number.isSafeInteger(request.expectedTotalVnd) ||
      !Number.isSafeInteger(request.expectedPriceDifferenceVnd)
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    await this.sync.revisions(
      requestBookingDepartureChange(
        this.bookings,
        {
          ...request,
          id,
          locale,
          customerUserId,
          departureId: requireBookingId(request.departureId),
        },
        context,
      ),
      context,
      id,
    );

    return this.queries.getCustomerBooking(id, locale, customerUserId, context);
  }

  async withdrawCustomerBookingRequest(
    request: WithdrawCustomerBookingRequestInput,
    context: GrpcCallContext,
  ) {
    const id = requireBookingId(request.id);
    const requestId = requireBookingId(request.requestId);
    const locale = requireTourLocale(request.locale);
    const customerUserId = requireBookingUserId(request.customerUserId);

    await withdrawBookingCustomerRequest(
      this.bookings,
      { id, requestId, locale, customerUserId },
      context,
    );

    return this.queries.getCustomerBooking(id, locale, customerUserId, context);
  }

  resolveBookingCancellationRequest(
    request: ResolveBookingCancellationRequestInput,
    context: GrpcCallContext,
  ) {
    const resolution = requireRequestResolution(request);

    return this.sync.booking(
      resolveBookingCancellationRequest(this.bookings, resolution, context),
      context,
    );
  }

  resolveBookingDepartureChangeRequest(
    request: ResolveBookingCancellationRequestInput,
    context: GrpcCallContext,
  ) {
    const resolution = requireRequestResolution(request);

    return this.sync.booking(
      resolveBookingDepartureRequest(this.bookings, resolution, context),
      context,
    );
  }

  cancel(request: CancelBookingRequest, context: GrpcCallContext) {
    requireBookingUserId(request.actorUserId);

    const note = requireBookingNote(request.note);

    if (
      ![
        'customer_requested',
        'unpaid',
        'departure_cancelled',
        'duplicate',
        'other',
      ].includes(request.reason)
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    const id = requireBookingId(request.id);

    return this.sync.booking(
      this.bookings.cancel(
        {
          ...request,
          id,
          locale: requireTourLocale(request.locale),
          note,
        },
        context,
        () => this.checkCancellation(id, request.expectedPaidVnd, context),
      ),
      context,
    );
  }

  confirm(request: ConfirmBookingRequest, context: GrpcCallContext) {
    requireBookingUserId(request.actorUserId);

    const note = requireBookingNote(request.note);

    return this.bookings.confirm(
      {
        ...request,
        id: requireBookingId(request.id),
        locale: requireTourLocale(request.locale),
        note,
      },
      context,
    );
  }

  changeDepartureOptions(
    { id, locale }: BookingIdRequest,
    context: GrpcCallContext,
  ) {
    return this.sync.revisions(
      this.queries.changeDepartureOptions(
        requireBookingId(id),
        requireTourLocale(locale),
        context,
      ),
      context,
    );
  }

  changeDeparture(
    request: ChangeBookingDepartureRequest,
    context: GrpcCallContext,
  ) {
    const reason = request.reason?.trim() ?? '';

    requireBookingUserId(request.actorUserId);

    if (reason.length > 5000) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.sync.booking(
      this.bookings.changeDeparture(
        {
          ...request,
          id: requireBookingId(request.id),
          departureId: requireBookingId(request.departureId),
          locale: requireTourLocale(request.locale),
          reason,
        },
        context,
      ),
      context,
    );
  }
}
