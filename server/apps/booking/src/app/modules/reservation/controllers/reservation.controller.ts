import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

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
  changeBookingDeparture(request: ChangeBookingDepartureRequest) {
    return this.bookings.changeDeparture(request);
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
  updateBookingContact(request: UpdateBookingContactRequest) {
    return this.bookings.updateContact(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.GET_BOOKING)
  getBooking(request: BookingIdRequest) {
    return this.bookings.get(request);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.ADJUST_BOOKING_PRICE,
  )
  adjustBookingPrice(request: AdjustBookingPriceRequest) {
    return this.bookings.adjustPrice(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.CANCEL_BOOKING)
  cancelBooking(request: CancelBookingRequest) {
    return this.bookings.cancel(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.CONFIRM_BOOKING)
  confirmBooking(request: ConfirmBookingRequest) {
    return this.bookings.confirm(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.EXTEND_BOOKING_HOLD)
  extendBookingHold(request: ExtendBookingHoldRequest) {
    return this.bookings.extendHold(request);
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
  updateBookingCounts(request: UpdateBookingCountsRequest) {
    return this.bookings.updateCounts(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.CREATE_BOOKING)
  createBooking(request: CreateBookingRequest) {
    return this.bookings.create(request);
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.UPDATE_BOOKING_PASSENGERS,
  )
  updateBookingPassengers(request: UpdateBookingPassengersRequest) {
    return this.bookings.updatePassengers(request);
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
