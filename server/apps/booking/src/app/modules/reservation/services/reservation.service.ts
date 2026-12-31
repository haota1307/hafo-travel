import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { isIn, isEmail } from 'class-validator';

import {
  BOOKING_PAYMENT_STATUSES,
  BOOKING_REFUND_STATUSES,
  BOOKING_SORT_FIELDS,
} from '@common/constants/booking.constants';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { REFUND_BANK_REFERENCE_MAX_LENGTH } from '@common/constants/refund.constants';
import type {
  BookingDuplicateRequest,
  OperationProgressRequest,
  BookingReminderCheck,
  UpdateBookingContactRequest,
  BookingIdRequest,
  RefundBookingSummariesRequest,
  AdjustBookingPriceRequest,
  BookingListQuery,
  CustomerBookingIdRequest,
  CustomerBookingsQuery,
  UpdateCustomerBookingContactRequest,
  UpdateCustomerBookingPassengersRequest,
  BookingLocaleRequest,
  UpdateBookingPassengersRequest,
  UpdateBookingCountsRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  requireTourLocale,
  requireBookingId,
  requireDistinctBookingIds,
  requireListRange,
  requireListSort,
} from '@booking/common/booking.validation';
import {
  requirePriceAdjustments,
  validBookingCounts,
} from '@booking/reservation/domain/booking-policy';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { ReservationReadRepository } from '@booking/reservation/repositories/reservation-read.repository';
import { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';
import { BookingPaymentSyncService } from '@booking/reservation/services/booking-payment-sync.service';
import {
  requireBookingNote,
  requireBookingUserId,
  requireCustomerBooking,
  requireFilterDates,
  requireStaffBookingContact,
} from '@booking/reservation/validators/booking-input';

@Injectable()
export class ReservationService {
  constructor(
    private readonly bookings: ReservationRepository,
    private readonly queries: ReservationReadRepository,
    private readonly sync: BookingPaymentSyncService,
    @Optional() private readonly payments?: BookingPaymentService,
  ) {}

  listCustomerBookings(
    { locale, customerUserId }: CustomerBookingsQuery,
    context: GrpcCallContext,
  ) {
    return this.queries.listCustomerBookings(
      requireTourLocale(locale),
      requireBookingUserId(customerUserId),
      context,
    );
  }

  getOperationProgress(request: OperationProgressRequest) {
    return this.queries.getOperationProgress(request);
  }

  async getCustomerBooking(
    { id, locale, customerUserId }: CustomerBookingIdRequest,
    context: GrpcCallContext,
  ) {
    const booking = await this.queries.getCustomerBooking(
      requireBookingId(id),
      requireTourLocale(locale),
      requireBookingUserId(customerUserId),
      context,
    );

    if (booking.transferNeedsReview) {
      return booking;
    }

    const transferNeedsReview = await this.payments?.detailTransferNeedsReview(
      booking.id,
      context,
    );

    return { ...booking, transferNeedsReview };
  }

  async updateCustomerBookingContact(
    request: UpdateCustomerBookingContactRequest,
    context: GrpcCallContext,
  ) {
    const name = request.name?.trim();
    const email = request.email?.trim();
    const phoneNumber = request.phoneNumber?.trim();
    const { id, locale, customerUserId } = requireCustomerBooking(request);

    if (
      !name ||
      name.length > 200 ||
      !email ||
      email.length > 254 ||
      !isEmail(email) ||
      !phoneNumber ||
      phoneNumber.length > 40
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    await this.bookings.updateContact(
      {
        id,
        locale,
        actorUserId: customerUserId,
        customerUserId,
        name,
        email,
        phoneNumber,
      },
      context,
    );

    return this.getCustomerBooking({ id, locale, customerUserId }, context);
  }

  async updateCustomerBookingPassengers(
    request: UpdateCustomerBookingPassengersRequest,
    context: GrpcCallContext,
  ) {
    const { id, locale, customerUserId } = requireCustomerBooking(request);

    await this.bookings.updatePassengers(
      { ...request, id, locale, actorUserId: customerUserId, customerUserId },
      context,
    );

    return this.getCustomerBooking({ id, locale, customerUserId }, context);
  }

  list(query: BookingListQuery, context: GrpcCallContext) {
    const {
      locale,
      page = 1,
      limit = 10,
      search = '',
      status,
      paymentStatus,
      refundStatus,
      tourId,
      departureId,
      inquiryId,
    } = query;

    requireListRange(page, limit, search);

    const sort = requireListSort(
      BOOKING_SORT_FIELDS,
      query.sortBy,
      query.sortOrder,
    );

    if (
      (status !== undefined &&
        !['pending', 'confirmed', 'cancelled', 'expiring'].includes(status)) ||
      (paymentStatus !== undefined &&
        !BOOKING_PAYMENT_STATUSES.some((value) => value === paymentStatus)) ||
      (refundStatus !== undefined &&
        !isIn(refundStatus, BOOKING_REFUND_STATUSES)) ||
      (query.customerRequest !== undefined &&
        query.customerRequest !== 'pending')
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    requireFilterDates(
      query.createdFrom,
      query.createdTo,
      query.departureFrom,
      query.departureTo,
    );

    return this.sync.revisions(
      this.queries.list(
        {
          ...query,
          ...sort,
          locale: requireTourLocale(locale),
          page,
          limit,
          search: search.trim(),
          inquiryId:
            inquiryId === undefined ? undefined : requireBookingId(inquiryId),
          tourId: tourId === undefined ? undefined : requireBookingId(tourId),
          departureId:
            departureId === undefined
              ? undefined
              : requireBookingId(departureId),
        },
        context,
      ),
      context,
    );
  }

  reconciliationAssignee(transactionId: string) {
    return this.queries.reconciliationAssignee(requireBookingId(transactionId));
  }

  checkReminder(request: BookingReminderCheck) {
    return this.queries.checkReminder({
      ...request,
      bookingId: requireBookingId(request.bookingId),
      customerUserId: requireBookingUserId(request.customerUserId),
    });
  }

  get({ id, locale }: BookingIdRequest, context: GrpcCallContext) {
    return this.sync.booking(
      this.queries.get(
        requireBookingId(id),
        requireTourLocale(locale),
        context,
      ),
      context,
    );
  }

  async listRefundBookingSummaries({
    bookingIds,
    locale,
  }: RefundBookingSummariesRequest) {
    if (bookingIds.length > 100) {
      throw new BadRequestException('Too many booking IDs');
    }

    const ids = requireDistinctBookingIds(bookingIds, 'Duplicate booking IDs');

    return {
      items: await this.queries.listRefundBookingSummaries(
        ids,
        requireTourLocale(locale),
      ),
    };
  }

  async searchRefundBookingIds(search: string) {
    const term = search.trim();

    if (!term || term.length > REFUND_BANK_REFERENCE_MAX_LENGTH) {
      throw new BadRequestException('Invalid refund search');
    }

    const matches = await this.queries.searchRefundBookingIds(term);

    return { bookingIds: matches.map(({ bookingId }) => bookingId) };
  }

  history({ id, locale }: BookingIdRequest, context: GrpcCallContext) {
    return this.sync.revisions(
      this.queries.history(
        requireBookingId(id),
        requireTourLocale(locale),
        context,
      ),
      context,
      id,
    );
  }

  departures(
    { locale, canConfirm }: BookingLocaleRequest,
    context: GrpcCallContext,
  ) {
    return this.sync.revisions(
      this.queries.departures(requireTourLocale(locale), context, canConfirm),
      context,
    );
  }

  duplicates(request: BookingDuplicateRequest) {
    return this.queries.duplicates({
      ...request,
      departureId: requireBookingId(request.departureId),
      email: request.email?.trim(),
      phoneNumber: request.phoneNumber?.trim(),
    });
  }

  updateContact(
    request: UpdateBookingContactRequest,
    context: GrpcCallContext,
  ) {
    const contact = requireStaffBookingContact(request);
    const note = requireBookingNote(request.note);

    return this.bookings.updateContact(
      {
        ...request,
        ...contact,
        note,
        id: requireBookingId(request.id),
        locale: requireTourLocale(request.locale),
      },
      context,
    );
  }

  adjustPrice(request: AdjustBookingPriceRequest, context: GrpcCallContext) {
    requireBookingUserId(request.actorUserId);

    return this.sync.revisions(
      this.bookings.adjustPrice(
        {
          ...request,
          ...requirePriceAdjustments(request),
          id: requireBookingId(request.id),
          locale: requireTourLocale(request.locale),
        },
        context,
      ),
      context,
      request.id,
    );
  }

  countOptions(request: BookingIdRequest, context: GrpcCallContext) {
    return this.sync.revisions(
      this.queries.countOptions(
        requireBookingId(request.id),
        requireTourLocale(request.locale),
        context,
      ),
      context,
      request.id,
    );
  }

  updateCounts(request: UpdateBookingCountsRequest, context: GrpcCallContext) {
    const reason = request.reason?.trim() ?? '';

    requireBookingUserId(request.actorUserId);

    if (!validBookingCounts(request) || reason.length > 5000) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.sync.revisions(
      this.bookings.updateCounts(
        {
          ...request,
          reason,
          id: requireBookingId(request.id),
          locale: requireTourLocale(request.locale),
        },
        context,
      ),
      context,
      request.id,
    );
  }

  updatePassengers(
    request: UpdateBookingPassengersRequest,
    context: GrpcCallContext,
  ) {
    requireBookingUserId(request.actorUserId);

    return this.bookings.updatePassengers(
      {
        ...request,
        id: requireBookingId(request.id),
        locale: requireTourLocale(request.locale),
      },
      context,
    );
  }
}
