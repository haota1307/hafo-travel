import { BadRequestException, Injectable } from '@nestjs/common';
import { isEmail, isUUID } from 'class-validator';

import { MAX_ONLINE_BOOKING_GUESTS } from '@common/constants/booking.constants';
import type {
  CreateBookingRequest,
  CreateCustomerBookingRequest,
  ExtendBookingHoldRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import { isDateTimeWithTimezone } from '@common/utils/date.util';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import {
  requireBookingId,
  requireTourLocale,
} from '@booking/common/booking.validation';
import {
  requirePriceAdjustments,
  validBookingCounts,
} from '@booking/reservation/domain/booking-policy';
import { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';
import {
  requireBookingNote,
  requireStaffBookingContact,
} from '@booking/reservation/validators/booking-input';

@Injectable()
export class BookingHoldService {
  constructor(private readonly bookings: ReservationRepository) {}

  create(request: CreateBookingRequest, processId?: string) {
    const contact = requireStaffBookingContact(request);

    if (!validBookingCounts(request)) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    const note = requireBookingNote(request.note);

    if (
      request.holdExpiresAt !== undefined &&
      !isDateTimeWithTimezone(request.holdExpiresAt)
    ) {
      throw new BadRequestException('BOOKING_HOLD_INVALID');
    }

    return this.bookings.create(
      {
        ...request,
        ...requirePriceAdjustments(request),
        ...contact,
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

  extendHold(request: ExtendBookingHoldRequest, context: GrpcCallContext) {
    if (
      !request.actorUserId?.trim() ||
      request.actorUserId.length > 128 ||
      !isDateTimeWithTimezone(request.holdExpiresAt)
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
}
