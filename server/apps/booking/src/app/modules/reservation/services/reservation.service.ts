import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { isIn, isEmail, isISO8601, isUUID } from 'class-validator';

import {
  BOOKING_PAYMENT_STATUSES,
  BOOKING_REFUND_STATUSES,
  BOOKING_SORT_FIELDS,
  TOUR_REVIEW_SORT_FIELDS,
  TOUR_REVIEW_MODERATION_ACTIONS,
  TOUR_REVIEW_STATUSES,
  CUSTOMER_BOOKING_CANCELLATION_REASONS,
  MAX_ONLINE_BOOKING_GUESTS,
} from '@common/constants/booking.constants';
import { SagaOrchestrationWorker } from '@common/saga-orchestration';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { REFUND_BANK_REFERENCE_MAX_LENGTH } from '@common/constants/refund.constants';
import type {
  Booking,
  BookingDuplicateRequest,
  OperationProgressRequest,
  BookingReminderCheck,
  UpdateBookingContactRequest,
  BookingIdRequest,
  RefundBookingSummariesRequest,
  AdjustBookingPriceRequest,
  BookingListQuery,
  TourReviewListQuery,
  ReplyToTourReviewRequest,
  ModerateTourReviewRequest,
  CustomerBookingIdRequest,
  SubmitTourReviewRequest,
  CustomerBookingsQuery,
  UpdateCustomerBookingContactRequest,
  UpdateCustomerBookingPassengersRequest,
  BookingLocaleRequest,
  CreateBookingRequest,
  CreateCustomerBookingRequest,
  ConfirmBookingRequest,
  CancelBookingRequest,
  CancelCustomerBookingRequest,
  RequestCustomerBookingCancellationRequest,
  RequestCustomerBookingDepartureChangeInput,
  ResolveBookingCancellationRequestInput,
  WithdrawCustomerBookingRequestInput,
  ExtendBookingHoldRequest,
  UpdateBookingPassengersRequest,
  UpdateBookingCountsRequest,
  ChangeBookingDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  requireTourLocale,
  requireBookingId,
  requireDistinctBookingIds,
  requireListRange,
  requireListSort,
} from '@booking/common/booking.validation';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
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

function requireCustomerUserId(customerUserId: string) {
  if (!customerUserId?.trim() || customerUserId.length > 128) {
    throw new BadRequestException('BOOKING_INVALID_INPUT');
  }

  return customerUserId;
}

function requireRequestResolution(
  request: ResolveBookingCancellationRequestInput,
) {
  const { actorUserId, decision } = request;
  const reason = request.reason?.trim();

  if (
    !actorUserId?.trim() ||
    actorUserId.length > 128 ||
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
export class ReservationService {
  constructor(
    private readonly bookings: ReservationRepository,
    private readonly queries: ReservationReadRepository,
    private readonly media: TourMediaService,
    private readonly worker: SagaOrchestrationWorker,
    @Optional() private readonly payments?: BookingPaymentService,
  ) {}

  listCustomerBookings(
    { locale, customerUserId }: CustomerBookingsQuery,
    context: GrpcCallContext,
  ) {
    return this.queries.listCustomerBookings(
      requireTourLocale(locale),
      requireCustomerUserId(customerUserId),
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
      requireCustomerUserId(customerUserId),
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

  private async validateTourReview(
    {
      id,
      locale,
      customerUserId,
      rating,
      comment = '',
      mediaIds = [],
    }: SubmitTourReviewRequest,
    context: GrpcCallContext,
  ) {
    const ids = mediaIds.map((id) => id.toLowerCase());

    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      ids.length > 5 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !isUUID(id, '4')) ||
      Array.from(comment).length > 2000
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return {
      id: requireBookingId(id),
      locale: requireTourLocale(locale),
      customerUserId: requireCustomerUserId(customerUserId),
      rating,
      comment: comment.trim(),
      images: await Promise.all(
        ids.map((mediaId) =>
          this.media.confirmReviewImage(mediaId, customerUserId, context),
        ),
      ),
    };
  }

  async submitTourReview(
    request: SubmitTourReviewRequest,
    context: GrpcCallContext,
  ) {
    return this.bookings.submitTourReview(
      await this.validateTourReview(request, context),
      context,
    );
  }

  async updateTourReview(
    request: SubmitTourReviewRequest,
    context: GrpcCallContext,
  ) {
    return this.bookings.updateTourReview(
      await this.validateTourReview(request, context),
      context,
    );
  }

  deleteTourReview(
    { id, locale, customerUserId }: CustomerBookingIdRequest,
    context: GrpcCallContext,
  ) {
    return this.bookings.deleteTourReview(
      {
        id: requireBookingId(id),
        locale: requireTourLocale(locale),
        customerUserId: requireCustomerUserId(customerUserId),
      },
      context,
    );
  }

  async updateCustomerBookingContact(
    request: UpdateCustomerBookingContactRequest,
    context: GrpcCallContext,
  ) {
    const name = request.name?.trim();
    const email = request.email?.trim();
    const phoneNumber = request.phoneNumber?.trim();
    const id = requireBookingId(request.id);
    const locale = requireTourLocale(request.locale);
    const customerUserId = requireCustomerUserId(request.customerUserId);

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
    const id = requireBookingId(request.id);
    const locale = requireTourLocale(request.locale);
    const customerUserId = requireCustomerUserId(request.customerUserId);

    await this.bookings.updatePassengers(
      { ...request, id, locale, actorUserId: customerUserId, customerUserId },
      context,
    );

    return this.getCustomerBooking({ id, locale, customerUserId }, context);
  }

  private async syncBookingPayment(
    result: Promise<
      Booking & { checkoutRunId?: string; departureChangeRunId?: string }
    >,
    context: GrpcCallContext,
  ) {
    const { checkoutRunId, departureChangeRunId, ...booking } = await result;
    const runId = checkoutRunId ?? departureChangeRunId;

    if (runId) {
      await this.worker.runIfDue(runId);
    } else {
      await this.payments?.syncRevisions(context, booking.id);
    }

    return booking;
  }

  private async withPaymentSync<T>(
    result: Promise<T>,
    context: GrpcCallContext,
    id?: string,
  ) {
    const response = await result;

    await this.payments?.syncRevisions(context, id);

    return response;
  }

  replyToTourReview({ id, reply }: ReplyToTourReviewRequest) {
    if (!reply?.trim()) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.bookings.replyToTourReview(requireBookingId(id), reply.trim());
  }

  moderateTourReview({ id, action, reason }: ModerateTourReviewRequest) {
    if (!isIn(action, TOUR_REVIEW_MODERATION_ACTIONS) || !reason?.trim()) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.bookings.moderateTourReview(
      requireBookingId(id),
      action,
      reason.trim(),
    );
  }

  listTourReviews(query: TourReviewListQuery) {
    const { page = 1, limit = 10, search = '', tourId, status, rating } = query;
    requireListRange(page, limit, search);

    const sort = requireListSort(
      TOUR_REVIEW_SORT_FIELDS,
      query.sortBy,
      query.sortOrder,
    );

    if (
      (status !== undefined && !isIn(status, TOUR_REVIEW_STATUSES)) ||
      (rating !== undefined && (rating < 1 || rating > 5))
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    for (const value of [query.createdFrom, query.createdTo]) {
      if (
        value !== undefined &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          !isISO8601(value, { strict: true }))
      ) {
        throw new BadRequestException('BOOKING_INVALID_INPUT');
      }
    }

    return this.queries.listTourReviews({
      ...query,
      ...sort,
      locale: requireTourLocale(query.locale),
      tourId: tourId === undefined ? undefined : requireBookingId(tourId),
      page,
      limit,
      search: search.trim(),
    });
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

    for (const value of [
      query.createdFrom,
      query.createdTo,
      query.departureFrom,
      query.departureTo,
    ]) {
      if (
        value !== undefined &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          !isISO8601(value, { strict: true }))
      ) {
        throw new BadRequestException('BOOKING_INVALID_INPUT');
      }
    }

    return this.withPaymentSync(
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
      customerUserId: requireCustomerUserId(request.customerUserId),
    });
  }

  get({ id, locale }: BookingIdRequest, context: GrpcCallContext) {
    return this.syncBookingPayment(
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
    return this.withPaymentSync(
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
    return this.withPaymentSync(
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
    const name = request.name?.trim();
    const email = request.email?.trim();
    const phoneNumber = request.phoneNumber?.trim();
    const note = request.note?.trim() ?? '';

    if (!email && !phoneNumber) {
      throw new BadRequestException('BOOKING_CONTACT_REQUIRED');
    }
    if (
      !name ||
      name.length > 200 ||
      (email !== undefined && (!isEmail(email) || email.length > 254)) ||
      (phoneNumber !== undefined &&
        (!phoneNumber || phoneNumber.length > 40)) ||
      !request.actorUserId?.trim() ||
      request.actorUserId.length > 128 ||
      note.length > 5000
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.bookings.updateContact(
      {
        ...request,
        name,
        email,
        phoneNumber,
        note,
        id: requireBookingId(request.id),
        locale: requireTourLocale(request.locale),
      },
      context,
    );
  }

  async cancelCustomerBooking(
    { id, locale, reason, customerUserId }: CancelCustomerBookingRequest,
    context: GrpcCallContext,
  ) {
    if (!isIn(reason, CUSTOMER_BOOKING_CANCELLATION_REASONS)) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    const bookingId = requireBookingId(id);

    await this.syncBookingPayment(
      this.bookings.cancelCustomer(
        {
          id: bookingId,
          locale: requireTourLocale(locale),
          customerUserId: requireCustomerUserId(customerUserId),
          reason,
        },
        context,
        async () => {
          if (!this.payments) {
            throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
          }

          await this.payments.checkCancellation(bookingId, 0, context);
        },
      ),
      context,
    );

    return {};
  }

  async requestCustomerBookingCancellation(
    request: RequestCustomerBookingCancellationRequest,
    context: GrpcCallContext,
  ) {
    const id = requireBookingId(request.id);
    const locale = requireTourLocale(request.locale);
    const customerUserId = requireCustomerUserId(request.customerUserId);

    if (!isIn(request.reason, CUSTOMER_BOOKING_CANCELLATION_REASONS)) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    await this.withPaymentSync(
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
      requireCustomerUserId(customerUserId),
      context,
    );
  }

  async requestCustomerBookingDepartureChange(
    request: RequestCustomerBookingDepartureChangeInput,
    context: GrpcCallContext,
  ) {
    const id = requireBookingId(request.id);
    const locale = requireTourLocale(request.locale);
    const customerUserId = requireCustomerUserId(request.customerUserId);

    if (
      request.expectedTotalVnd === undefined ||
      request.expectedTotalVnd < 0 ||
      !Number.isSafeInteger(request.expectedTotalVnd) ||
      !Number.isSafeInteger(request.expectedPriceDifferenceVnd)
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    await this.withPaymentSync(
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
    const customerUserId = requireCustomerUserId(request.customerUserId);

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

    return this.syncBookingPayment(
      resolveBookingCancellationRequest(this.bookings, resolution, context),
      context,
    );
  }

  resolveBookingDepartureChangeRequest(
    request: ResolveBookingCancellationRequestInput,
    context: GrpcCallContext,
  ) {
    const resolution = requireRequestResolution(request);

    return this.syncBookingPayment(
      resolveBookingDepartureRequest(this.bookings, resolution, context),
      context,
    );
  }

  cancel(request: CancelBookingRequest, context: GrpcCallContext) {
    const note = request.note?.trim() ?? '';

    if (
      !request.actorUserId?.trim() ||
      request.actorUserId.length > 128 ||
      note.length > 5000 ||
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

    return this.syncBookingPayment(
      this.bookings.cancel(
        {
          ...request,
          id: requireBookingId(request.id),
          locale: requireTourLocale(request.locale),
          note,
        },
        context,
        async () => {
          if (!this.payments) {
            throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
          }

          await this.payments.checkCancellation(
            requireBookingId(request.id),
            request.expectedPaidVnd,
            context,
          );
        },
      ),
      context,
    );
  }

  confirm(request: ConfirmBookingRequest, context: GrpcCallContext) {
    const note = request.note?.trim() ?? '';

    if (
      !request.actorUserId?.trim() ||
      request.actorUserId.length > 128 ||
      note.length > 5000
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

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

  extendHold(request: ExtendBookingHoldRequest, context: GrpcCallContext) {
    if (
      !request.actorUserId?.trim() ||
      request.actorUserId.length > 128 ||
      !isISO8601(request.holdExpiresAt, { strict: true }) ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(request.holdExpiresAt)
    ) {
      throw new BadRequestException('BOOKING_HOLD_INVALID');
    }

    return this.bookings.extendHold(
      {
        ...request,
        id: requireBookingId(request.id),
        locale: requireTourLocale(request.locale),
      },
      context,
    );
  }

  adjustPrice(request: AdjustBookingPriceRequest, context: GrpcCallContext) {
    if (!request.actorUserId?.trim() || request.actorUserId.length > 128) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.withPaymentSync(
      this.bookings.adjustPrice(
        {
          ...request,
          ...this.priceAdjustments(request),
          id: requireBookingId(request.id),
          locale: requireTourLocale(request.locale),
        },
        context,
      ),
      context,
      request.id,
    );
  }

  private priceAdjustments(
    request: Pick<
      CreateBookingRequest,
      'discountVnd' | 'surchargeVnd' | 'discountReason' | 'surchargeReason'
    >,
  ) {
    const discountVnd = request.discountVnd ?? 0;
    const surchargeVnd = request.surchargeVnd ?? 0;
    const discountReason = request.discountReason?.trim() ?? '';
    const surchargeReason = request.surchargeReason?.trim() ?? '';

    if (
      !Number.isSafeInteger(discountVnd) ||
      discountVnd < 0 ||
      !Number.isSafeInteger(surchargeVnd) ||
      surchargeVnd < 0 ||
      discountReason.length > 5000 ||
      surchargeReason.length > 5000 ||
      (discountVnd > 0 && !discountReason) ||
      (surchargeVnd > 0 && !surchargeReason)
    ) {
      throw new BadRequestException('BOOKING_ADJUSTMENT_INVALID');
    }

    return { discountVnd, surchargeVnd, discountReason, surchargeReason };
  }

  create(request: CreateBookingRequest, processId?: string) {
    const name = request.name?.trim();
    const email = request.email?.trim();
    const phoneNumber = request.phoneNumber?.trim();
    const note = request.note?.trim() ?? '';
    const counts = [
      request.adultCount,
      request.childCount,
      request.infantCount,
    ];

    if (!email && !phoneNumber) {
      throw new BadRequestException('BOOKING_CONTACT_REQUIRED');
    }
    if (
      !name ||
      name.length > 200 ||
      (email !== undefined && (!isEmail(email) || email.length > 254)) ||
      (phoneNumber !== undefined &&
        (!phoneNumber || phoneNumber.length > 40)) ||
      !request.actorUserId?.trim() ||
      request.actorUserId.length > 128 ||
      counts.some(
        (value) => !Number.isInteger(value) || value < 0 || value > 0x7fffffff,
      ) ||
      request.adultCount < 1 ||
      note.length > 5000
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }
    if (
      request.holdExpiresAt !== undefined &&
      (!isISO8601(request.holdExpiresAt, { strict: true }) ||
        !/(Z|[+-]\d{2}:\d{2})$/.test(request.holdExpiresAt))
    ) {
      throw new BadRequestException('BOOKING_HOLD_INVALID');
    }

    return this.bookings.create(
      {
        ...request,
        ...this.priceAdjustments(request),
        name,
        email,
        phoneNumber,
        note,
        departureId: requireBookingId(request.departureId),
        inquiryId: request.inquiryId
          ? requireBookingId(request.inquiryId)
          : undefined,
        locale: requireTourLocale(request.locale),
      },
      processId,
    );
  }

  createCustomerBooking(
    request: CreateCustomerBookingRequest,
    processId?: string,
  ) {
    const name = request.name?.trim();
    const email = request.email?.trim();
    const phoneNumber = request.phoneNumber?.trim();
    const note = request.note?.trim() ?? '';
    const { adultCount, childCount, infantCount } = request;
    const prices = [
      request.expectedAdultPriceVnd,
      ...(childCount > 0 ? [request.expectedChildPriceVnd] : []),
      ...(infantCount > 0 ? [request.expectedInfantPriceVnd] : []),
    ];

    if (
      !name ||
      name.length > 200 ||
      !email ||
      !isEmail(email) ||
      email.length > 254 ||
      !phoneNumber ||
      phoneNumber.length > 40 ||
      note.length > 5000 ||
      !request.customerUserId?.trim() ||
      request.customerUserId.length > 128 ||
      !isUUID(request.idempotencyKey, '4') ||
      (request.paymentChoice !== undefined &&
        request.paymentChoice !== 'deposit' &&
        request.paymentChoice !== 'full') ||
      adultCount < 1 ||
      adultCount + childCount + infantCount > MAX_ONLINE_BOOKING_GUESTS ||
      [adultCount, childCount, infantCount].some(
        (count) => !Number.isInteger(count) || count < 0,
      ) ||
      prices.some(
        (price) =>
          price === undefined || !Number.isSafeInteger(price) || price < 0,
      )
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.bookings.createCustomerBooking(
      {
        ...request,
        name,
        email,
        phoneNumber,
        note,
        departureId: requireBookingId(request.departureId),
        locale: requireTourLocale(request.locale),
      },
      processId,
    );
  }

  countOptions(request: BookingIdRequest, context: GrpcCallContext) {
    return this.withPaymentSync(
      this.queries.countOptions(
        requireBookingId(request.id),
        requireTourLocale(request.locale),
        context,
      ),
      context,
      request.id,
    );
  }

  changeDepartureOptions(
    { id, locale }: BookingIdRequest,
    context: GrpcCallContext,
  ) {
    return this.withPaymentSync(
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

    if (
      !request.actorUserId?.trim() ||
      request.actorUserId.length > 128 ||
      reason.length > 5000
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.syncBookingPayment(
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

  updateCounts(request: UpdateBookingCountsRequest, context: GrpcCallContext) {
    const reason = request.reason?.trim() ?? '';
    const counts = [
      request.adultCount,
      request.childCount,
      request.infantCount,
    ];

    if (
      !request.actorUserId?.trim() ||
      request.actorUserId.length > 128 ||
      counts.some(
        (value) => !Number.isInteger(value) || value < 0 || value > 0x7fffffff,
      ) ||
      request.adultCount < 1 ||
      reason.length > 5000
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.withPaymentSync(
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
    if (!request.actorUserId?.trim() || request.actorUserId.length > 128) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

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
