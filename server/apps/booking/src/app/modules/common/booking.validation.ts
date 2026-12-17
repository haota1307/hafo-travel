import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';

import { TOUR_LOCALES } from '@common/constants/tour.constants';

import { maxUnsignedInteger } from '@booking/common/booking.constants';

export function requireTourLocale(value: string) {
  const locale = TOUR_LOCALES.find((item) => item === (value || 'vi'));

  if (!locale) {
    throw new BadRequestException('Invalid tour locale');
  }

  return locale;
}

export function requireBookingId(
  id: string | undefined,
  message = 'Invalid record ID',
) {
  if (!id || !isUUID(id, '4')) {
    throw new BadRequestException(message);
  }

  return id.toLowerCase();
}

export function requireDistinctBookingIds(
  ids: string[],
  duplicateMessage: string,
  invalidMessage?: string,
) {
  const normalized = ids.map((id) => requireBookingId(id, invalidMessage));

  if (new Set(normalized).size !== normalized.length) {
    throw new BadRequestException(duplicateMessage);
  }

  return normalized;
}

export function requireListRange(
  page: number,
  limit: number,
  search: string,
  message = 'Invalid list filters',
) {
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > maxUnsignedInteger ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    search.length > 100
  ) {
    throw new BadRequestException(message);
  }
}

export function requireListSort<Field extends string>(
  fields: readonly Field[],
  sortBy?: string,
  sortOrder?: string,
  message = 'Invalid list sorting',
) {
  const field = fields.find((value) => value === sortBy);

  if (
    (sortBy !== undefined && !field) ||
    (sortOrder !== undefined && sortOrder !== 'asc' && sortOrder !== 'desc')
  ) {
    throw new BadRequestException(message);
  }

  return { sortBy: field, descending: sortOrder === 'desc' };
}
