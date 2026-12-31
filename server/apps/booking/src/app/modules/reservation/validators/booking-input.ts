import { BadRequestException } from '@nestjs/common';
import { isEmail } from 'class-validator';

import type {
  CreateBookingRequest,
  CustomerBookingIdRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import { isDateOnly } from '@common/utils/date.util';

import {
  requireBookingId,
  requireTourLocale,
} from '@booking/common/booking.validation';

export function requireBookingUserId(userId: string) {
  if (!userId?.trim() || userId.length > 128) {
    throw new BadRequestException('BOOKING_INVALID_INPUT');
  }

  return userId;
}

export function requireStaffBookingContact(
  request: Pick<
    CreateBookingRequest,
    'name' | 'email' | 'phoneNumber' | 'actorUserId'
  >,
) {
  const name = request.name?.trim();
  const email = request.email?.trim();
  const phoneNumber = request.phoneNumber?.trim();

  if (!email && !phoneNumber) {
    throw new BadRequestException('BOOKING_CONTACT_REQUIRED');
  }
  if (
    !name ||
    name.length > 200 ||
    (email !== undefined && (!isEmail(email) || email.length > 254)) ||
    (phoneNumber !== undefined && (!phoneNumber || phoneNumber.length > 40))
  ) {
    throw new BadRequestException('BOOKING_INVALID_INPUT');
  }

  requireBookingUserId(request.actorUserId);

  return { name, email, phoneNumber };
}

export function requireBookingNote(value?: string) {
  const note = value?.trim() ?? '';

  if (note.length > 5000) {
    throw new BadRequestException('BOOKING_INVALID_INPUT');
  }

  return note;
}

export function requireCustomerBooking({
  id,
  locale,
  customerUserId,
}: CustomerBookingIdRequest) {
  return {
    id: requireBookingId(id),
    locale: requireTourLocale(locale),
    customerUserId: requireBookingUserId(customerUserId),
  };
}

export function requireFilterDates(...dates: (string | undefined)[]) {
  for (const value of dates) {
    if (value !== undefined && !isDateOnly(value)) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }
  }
}
