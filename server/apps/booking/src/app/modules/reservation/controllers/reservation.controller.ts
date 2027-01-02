import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller, NotFoundException } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { ProcessId } from '@common/decorators/process-id.decorator';
import { grpcCallContext } from '@common/utils/rpc.util';
import {
  BOOKING_SERVICE_METHODS,
  BOOKING_SERVICE_NAME,
  type BookingDuplicateRequest,
  type UpdateBookingContactRequest,
  type ReconciliationAssigneeRequest,
  type BookingReminderCheck,
  type BookingIdRequest,
  type RefundBookingSummariesRequest,
  type RefundBookingSearch,
  type AdjustBookingPriceRequest,
  type OperationProgressRequest,
  type RetryPaymentAdjustmentRequest,
  type SagaListRequest,
  type SagaListResponse,
  type SagaDetailRequest,
  type SagaDetail,
  type SagaInterventionRequest,
  type BookingListQuery,
  type TourReviewListQuery,
  type ReplyToTourReviewRequest,
  type ModerateTourReviewRequest,
  type CustomerBookingIdRequest,
  type SubmitTourReviewRequest,
  type CustomerBookingsQuery,
  type UpdateCustomerBookingContactRequest,
  type UpdateCustomerBookingPassengersRequest,
  type BookingLocaleRequest,
  type CreateBookingRequest,
  type CreateCustomerBookingRequest,
  type ConfirmBookingRequest,
  type CancelBookingRequest,
  type CancelCustomerBookingRequest,
  type RequestCustomerBookingCancellationRequest,
  type RequestCustomerBookingDepartureChangeInput,
  type ResolveBookingCancellationRequestInput,
  type WithdrawCustomerBookingRequestInput,
  type ExtendBookingHoldRequest,
  type UpdateBookingPassengersRequest,
  type UpdateBookingCountsRequest,
  type ChangeBookingDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  SagaOrchestrationService,
  type SagaListStatus,
} from '@common/saga-orchestration';
import { BookingChangeService } from '@booking/reservation/services/booking-change.service';
import { TourReviewService } from '@booking/reservation/services/tour-review.service';
import { BookingHoldService } from '@booking/reservation/services/booking-hold.service';
import { ReservationService } from '@booking/reservation/services/reservation.service';
import { sagaDetail } from '@booking/reservation/mappers/saga-detail.mapper';
import { SagaInterventionService } from '@booking/reservation/services/saga-intervention.service';

@Controller()
export class ReservationController {
  constructor(
    private readonly bookings: ReservationService,
    private readonly holds: BookingHoldService,
    private readonly changes: BookingChangeService,
    private readonly reviews: TourReviewService,
    private readonly sagas: SagaOrchestrationService,
    private readonly interventions: SagaInterventionService,
  ) {}

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.RETRY_PAYMENT_ADJUSTMENT,
  )
  retryPaymentAdjustment(request: RetryPaymentAdjustmentRequest) {
    return this.bookings.retryPaymentAdjustment(request);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_OPERATION_PROGRESS,
  )
  getOperationProgress(request: OperationProgressRequest) {
    return this.bookings.getOperationProgress(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.INTERVENE_SAGA)
  interveneSaga(
    @Payload() request: SagaInterventionRequest,
    @ProcessId() processId: string,
  ) {
    return this.interventions.intervene(request, processId);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.GET_SAGA)
  async getSaga({
    id,
    includeBooking,
  }: SagaDetailRequest): Promise<SagaDetail> {
    const run = await this.sagas.inspect(id);

    if (!run) {
      throw new NotFoundException('Saga not found');
    }

    const children = run.childCount ? await this.sagas.children(id) : [];

    return {
      ...sagaDetail(run, children, includeBooking),
      target: this.interventions.target(run),
    };
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.LIST_SAGAS)
  async listSagas({
    page,
    limit,
    names,
    statuses,
    search,
    from,
    to,
  }: SagaListRequest): Promise<SagaListResponse> {
    const { items, total, statistics } = await this.sagas.list({
      page,
      pageSize: limit,
      names: names?.length ? names : undefined,
      statuses: statuses?.length ? (statuses as SagaListStatus[]) : undefined,
      search,
      from: from ? Date.parse(from) : undefined,
      to: to ? Date.parse(to) : undefined,
    });

    return {
      total,
      statistics,
      items: items.map(
        ({ id, name, references, step, status, attempts, updatedAt }) => ({
          id,
          name,
          references,
          step,
          status,
          attempts,
          updatedAt: new Date(updatedAt).toISOString(),
        }),
      ),
    };
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.CHANGE_BOOKING_DEPARTURE,
  )
  changeBookingDeparture(
    request: ChangeBookingDepartureRequest,
    metadata: Metadata,
    call: ServerUnaryCall<ChangeBookingDepartureRequest, unknown>,
  ) {
    return this.changes.changeDeparture(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_BOOKING_CHANGE_DEPARTURE_OPTIONS,
  )
  getBookingChangeDepartureOptions(
    request: BookingIdRequest,
    metadata: Metadata,
    call: ServerUnaryCall<BookingIdRequest, unknown>,
  ) {
    return this.changes.changeDepartureOptions(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.LIST_TOUR_REVIEWS)
  listTourReviews(request: TourReviewListQuery) {
    return this.reviews.listTourReviews(request);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.REPLY_TO_TOUR_REVIEW,
  )
  replyToTourReview(request: ReplyToTourReviewRequest) {
    return this.reviews.replyToTourReview(request);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.MODERATE_TOUR_REVIEW,
  )
  moderateTourReview(request: ModerateTourReviewRequest) {
    return this.reviews.moderateTourReview(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.LIST_BOOKINGS)
  listBookings(
    request: BookingListQuery,
    metadata: Metadata,
    call: ServerUnaryCall<BookingListQuery, unknown>,
  ) {
    return this.bookings.list(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.LIST_CUSTOMER_BOOKINGS,
  )
  listCustomerBookings(
    request: CustomerBookingsQuery,
    metadata: Metadata,
    call: ServerUnaryCall<CustomerBookingsQuery, unknown>,
  ) {
    return this.bookings.listCustomerBookings(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_CUSTOMER_BOOKING,
  )
  getCustomerBooking(
    request: CustomerBookingIdRequest,
    metadata: Metadata,
    call: ServerUnaryCall<CustomerBookingIdRequest, unknown>,
  ) {
    return this.bookings.getCustomerBooking(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.SUBMIT_TOUR_REVIEW)
  submitTourReview(
    request: SubmitTourReviewRequest,
    metadata: Metadata,
    call: ServerUnaryCall<SubmitTourReviewRequest, unknown>,
  ) {
    return this.reviews.submitTourReview(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.UPDATE_TOUR_REVIEW)
  updateTourReview(
    request: SubmitTourReviewRequest,
    metadata: Metadata,
    call: ServerUnaryCall<SubmitTourReviewRequest, unknown>,
  ) {
    return this.reviews.updateTourReview(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.DELETE_TOUR_REVIEW)
  deleteTourReview(
    request: CustomerBookingIdRequest,
    metadata: Metadata,
    call: ServerUnaryCall<CustomerBookingIdRequest, unknown>,
  ) {
    return this.reviews.deleteTourReview(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.UPDATE_CUSTOMER_BOOKING_CONTACT,
  )
  updateCustomerBookingContact(
    request: UpdateCustomerBookingContactRequest,
    metadata: Metadata,
    call: ServerUnaryCall<UpdateCustomerBookingContactRequest, unknown>,
  ) {
    return this.bookings.updateCustomerBookingContact(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.UPDATE_CUSTOMER_BOOKING_PASSENGERS,
  )
  updateCustomerBookingPassengers(
    request: UpdateCustomerBookingPassengersRequest,
    metadata: Metadata,
    call: ServerUnaryCall<UpdateCustomerBookingPassengersRequest, unknown>,
  ) {
    return this.bookings.updateCustomerBookingPassengers(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.CHECK_BOOKING_DUPLICATES,
  )
  checkBookingDuplicates(request: BookingDuplicateRequest) {
    return this.bookings.duplicates(request);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.UPDATE_BOOKING_CONTACT,
  )
  updateBookingContact(
    request: UpdateBookingContactRequest,
    metadata: Metadata,
    call: ServerUnaryCall<UpdateBookingContactRequest, unknown>,
  ) {
    return this.bookings.updateContact(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_RECONCILIATION_ASSIGNEE,
  )
  getReconciliationAssignee(request: ReconciliationAssigneeRequest) {
    return this.bookings.reconciliationAssignee(request.transactionId);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.CHECK_BOOKING_REMINDER,
  )
  checkBookingReminder(request: BookingReminderCheck) {
    return this.bookings.checkReminder(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.GET_BOOKING)
  getBooking(
    request: BookingIdRequest,
    metadata: Metadata,
    call: ServerUnaryCall<BookingIdRequest, unknown>,
  ) {
    return this.bookings.get(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.LIST_REFUND_BOOKING_SUMMARIES,
  )
  listRefundBookingSummaries(
    @Payload() request: RefundBookingSummariesRequest,
  ) {
    return this.bookings.listRefundBookingSummaries(request);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.SEARCH_REFUND_BOOKING_IDS,
  )
  searchRefundBookingIds(@Payload() { search }: RefundBookingSearch) {
    return this.bookings.searchRefundBookingIds(search);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.ADJUST_BOOKING_PRICE,
  )
  adjustBookingPrice(
    request: AdjustBookingPriceRequest,
    metadata: Metadata,
    call: ServerUnaryCall<AdjustBookingPriceRequest, unknown>,
  ) {
    return this.bookings.adjustPrice(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.CANCEL_CUSTOMER_BOOKING,
  )
  cancelCustomerBooking(
    request: CancelCustomerBookingRequest,
    metadata: Metadata,
    call: ServerUnaryCall<CancelCustomerBookingRequest, unknown>,
  ) {
    return this.changes.cancelCustomerBooking(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.CANCEL_BOOKING)
  cancelBooking(
    request: CancelBookingRequest,
    metadata: Metadata,
    call: ServerUnaryCall<CancelBookingRequest, unknown>,
  ) {
    return this.changes.cancel(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.REQUEST_CUSTOMER_BOOKING_CANCELLATION,
  )
  requestCustomerBookingCancellation(
    request: RequestCustomerBookingCancellationRequest,
    metadata: Metadata,
    call: ServerUnaryCall<RequestCustomerBookingCancellationRequest, unknown>,
  ) {
    return this.changes.requestCustomerBookingCancellation(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_CUSTOMER_BOOKING_DEPARTURE_CHANGE_OPTIONS,
  )
  getCustomerBookingDepartureChangeOptions(
    request: CustomerBookingIdRequest,
    metadata: Metadata,
    call: ServerUnaryCall<CustomerBookingIdRequest, unknown>,
  ) {
    return this.changes.customerDepartureChangeOptions(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.REQUEST_CUSTOMER_BOOKING_DEPARTURE_CHANGE,
  )
  requestCustomerBookingDepartureChange(
    request: RequestCustomerBookingDepartureChangeInput,
    metadata: Metadata,
    call: ServerUnaryCall<RequestCustomerBookingDepartureChangeInput, unknown>,
  ) {
    return this.changes.requestCustomerBookingDepartureChange(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.RESOLVE_BOOKING_DEPARTURE_CHANGE_REQUEST,
  )
  resolveBookingDepartureChangeRequest(
    request: ResolveBookingCancellationRequestInput,
    metadata: Metadata,
    call: ServerUnaryCall<ResolveBookingCancellationRequestInput, unknown>,
  ) {
    return this.changes.resolveBookingDepartureChangeRequest(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.WITHDRAW_CUSTOMER_BOOKING_REQUEST,
  )
  withdrawCustomerBookingRequest(
    request: WithdrawCustomerBookingRequestInput,
    metadata: Metadata,
    call: ServerUnaryCall<WithdrawCustomerBookingRequestInput, unknown>,
  ) {
    return this.changes.withdrawCustomerBookingRequest(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.RESOLVE_BOOKING_CANCELLATION_REQUEST,
  )
  resolveBookingCancellationRequest(
    request: ResolveBookingCancellationRequestInput,
    metadata: Metadata,
    call: ServerUnaryCall<ResolveBookingCancellationRequestInput, unknown>,
  ) {
    return this.changes.resolveBookingCancellationRequest(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.CONFIRM_BOOKING)
  confirmBooking(
    request: ConfirmBookingRequest,
    metadata: Metadata,
    call: ServerUnaryCall<ConfirmBookingRequest, unknown>,
  ) {
    return this.changes.confirm(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.EXTEND_BOOKING_HOLD)
  extendBookingHold(
    request: ExtendBookingHoldRequest,
    metadata: Metadata,
    call: ServerUnaryCall<ExtendBookingHoldRequest, unknown>,
  ) {
    return this.holds.extendHold(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_BOOKING_COUNT_OPTIONS,
  )
  getBookingCountOptions(
    request: BookingIdRequest,
    metadata: Metadata,
    call: ServerUnaryCall<BookingIdRequest, unknown>,
  ) {
    return this.bookings.countOptions(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.UPDATE_BOOKING_COUNTS,
  )
  updateBookingCounts(
    request: UpdateBookingCountsRequest,
    metadata: Metadata,
    call: ServerUnaryCall<UpdateBookingCountsRequest, unknown>,
  ) {
    return this.bookings.updateCounts(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.CREATE_BOOKING)
  createBooking(
    @Payload() request: CreateBookingRequest,
    @ProcessId() processId?: string,
  ) {
    return this.holds.create(request, processId);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.CREATE_CUSTOMER_BOOKING,
  )
  createCustomerBooking(
    @Payload() request: CreateCustomerBookingRequest,
    @ProcessId() processId?: string,
  ) {
    return this.holds.createCustomerBooking(request, processId);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.UPDATE_BOOKING_PASSENGERS,
  )
  updateBookingPassengers(
    request: UpdateBookingPassengersRequest,
    metadata: Metadata,
    call: ServerUnaryCall<UpdateBookingPassengersRequest, unknown>,
  ) {
    return this.bookings.updatePassengers(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.LIST_BOOKING_DEPARTURES,
  )
  listBookingDepartures(
    request: BookingLocaleRequest,
    metadata: Metadata,
    call: ServerUnaryCall<BookingLocaleRequest, unknown>,
  ) {
    return this.bookings.departures(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.GET_BOOKING_HISTORY)
  getBookingHistory(
    request: BookingIdRequest,
    metadata: Metadata,
    call: ServerUnaryCall<BookingIdRequest, unknown>,
  ) {
    return this.bookings.history(request, grpcCallContext(metadata, call));
  }
}
