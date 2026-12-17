import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  BOOKING_SERVICE_METHODS,
  BOOKING_SERVICE_NAME,
  type BookingDuplicateRequest,
  type UpdateBookingContactRequest,
  type BookingIdRequest,
  type AdjustBookingPriceRequest,
  type BookingListQuery,
  type BookingLocaleRequest,
  type CreateBookingRequest,
  type ConfirmBookingRequest,
  type CancelBookingRequest,
  type ExtendBookingHoldRequest,
  type UpdateBookingPassengersRequest,
  type UpdateBookingCountsRequest,
  type ChangeBookingDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import { ReservationService } from '@booking/reservation/services/reservation.service';

@Controller()
export class ReservationController {
  constructor(private readonly bookings: ReservationService) {}

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.CHANGE_BOOKING_DEPARTURE,
  )
  changeBookingDeparture(
    @Payload() request: ChangeBookingDepartureRequest,
    @ProcessId() processId?: string,
  ) {
    return this.bookings.changeDeparture(request, processId);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_BOOKING_CHANGE_DEPARTURE_OPTIONS,
  )
  getBookingChangeDepartureOptions(request: BookingIdRequest) {
    return this.bookings.changeDepartureOptions(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.LIST_BOOKINGS)
  listBookings(request: BookingListQuery) {
    return this.bookings.list(request);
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
    @Payload() request: UpdateBookingContactRequest,
    @ProcessId() processId?: string,
  ) {
    return this.bookings.updateContact(request, processId);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.GET_BOOKING)
  getBooking(request: BookingIdRequest) {
    return this.bookings.get(request);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.ADJUST_BOOKING_PRICE,
  )
  adjustBookingPrice(
    @Payload() request: AdjustBookingPriceRequest,
    @ProcessId() processId?: string,
  ) {
    return this.bookings.adjustPrice(request, processId);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.CANCEL_BOOKING)
  cancelBooking(
    @Payload() request: CancelBookingRequest,
    @ProcessId() processId?: string,
  ) {
    return this.bookings.cancel(request, processId);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.CONFIRM_BOOKING)
  confirmBooking(
    @Payload() request: ConfirmBookingRequest,
    @ProcessId() processId?: string,
  ) {
    return this.bookings.confirm(request, processId);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.EXTEND_BOOKING_HOLD)
  extendBookingHold(
    @Payload() request: ExtendBookingHoldRequest,
    @ProcessId() processId?: string,
  ) {
    return this.bookings.extendHold(request, processId);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_BOOKING_COUNT_OPTIONS,
  )
  getBookingCountOptions(request: BookingIdRequest) {
    return this.bookings.countOptions(request);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.UPDATE_BOOKING_COUNTS,
  )
  updateBookingCounts(
    @Payload() request: UpdateBookingCountsRequest,
    @ProcessId() processId?: string,
  ) {
    return this.bookings.updateCounts(request, processId);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.CREATE_BOOKING)
  createBooking(
    @Payload() request: CreateBookingRequest,
    @ProcessId() processId?: string,
  ) {
    return this.bookings.create(request, processId);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.UPDATE_BOOKING_PASSENGERS,
  )
  updateBookingPassengers(
    @Payload() request: UpdateBookingPassengersRequest,
    @ProcessId() processId?: string,
  ) {
    return this.bookings.updatePassengers(request, processId);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.LIST_BOOKING_DEPARTURES,
  )
  listBookingDepartures(request: BookingLocaleRequest) {
    return this.bookings.departures(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.GET_BOOKING_HISTORY)
  getBookingHistory(request: BookingIdRequest) {
    return this.bookings.history(request);
  }
}
