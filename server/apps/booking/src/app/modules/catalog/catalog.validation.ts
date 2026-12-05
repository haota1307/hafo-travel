import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';

import type { TourPage } from '@common/interfaces/grpc/booking/v1/booking';

import {
  locales,
  maxTourDuration,
  maxTourSlugLength,
  maxUnsignedInteger,
  tourSlugPattern,
} from '@booking/catalog/catalog.constants';

export function requireTourLocale(value: string) {
  const locale = locales.find((item) => item === (value || 'vi'));

  if (!locale) {
    throw new BadRequestException('Invalid tour locale');
  }

  return locale;
}

export function requireBookingId(id: string | undefined) {
  if (!id || !isUUID(id, '4')) {
    throw new BadRequestException('Invalid record ID');
  }

  return id.toLowerCase();
}

export function requireListRange(page: number, limit: number, search: string) {
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > maxUnsignedInteger ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    search.length > 100
  ) {
    throw new BadRequestException('Invalid list filters');
  }
}

export function requireListSort<Field extends string>(
  fields: readonly Field[],
  sortBy?: string,
  sortOrder?: string,
) {
  const field = fields.find((value) => value === sortBy);

  if (
    (sortBy !== undefined && !field) ||
    (sortOrder !== undefined && sortOrder !== 'asc' && sortOrder !== 'desc')
  ) {
    throw new BadRequestException('Invalid list sorting');
  }

  return { sortBy: field, descending: sortOrder === 'desc' };
}

export function normalizeTitle(text: string) {
  return trim(text, 256);
}

export function requireTourDuration(days: number) {
  if (!Number.isInteger(days) || days < 1 || days > maxTourDuration) {
    throw new BadRequestException('Invalid tour duration');
  }

  return days;
}

export function normalizeTourPage(page: TourPage): TourPage {
  const { program, food, meeting } = page;

  if (page.durationDays !== undefined) {
    requireTourDuration(page.durationDays);
  }

  return {
    title: normalizeTitle(page.title),
    description: trim(page.description),
    headline: textItems(page.headline),
    locationLabel: normalizeTitle(page.locationLabel),
    durationDays: page.durationDays,
    dates: trim(page.dates),
    guests: trim(page.guests),
    images: items(page.images, 4),
    coverImage: page.coverImage,
    cardTitle: textItems(page.cardTitle),
    cardProperties: items(page.cardProperties).map(({ label, detail }) => ({
      label: trim(label),
      detail: trim(detail),
    })),
    about: textItems(page.about),
    included: items(page.included).map((column) => ({
      items: items(column.items).map(({ icon, label }) => ({
        icon: trim(icon),
        label: trim(label),
      })),
    })),
    special: textItems(page.special),
    program: program && {
      checkIn: trim(program.checkIn),
      checkOut: trim(program.checkOut),
      description: textItems(program.description),
    },
    schedule: items(page.schedule).map(({ time, description }) => ({
      time: trim(time),
      description: trim(description),
    })),
    scheduleDescription: textItems(page.scheduleDescription),
    itinerary: items(page.itinerary, maxTourDuration).map(
      ({ title, description }) => ({
        title: trim(title),
        description: trim(description),
      }),
    ),
    food: food && {
      description: textItems(food.description),
      meals: textItems(food.meals),
      diets: textItems(food.diets),
      images: items(food.images, 40),
    },
    team: items(page.team, 40).map(({ name, role, bio, image }) => ({
      name: trim(name),
      role: trim(role),
      bio: textItems(bio),
      image,
    })),
    meeting: meeting && {
      address: textItems(meeting.address),
      description: textItems(meeting.description),
      image: meeting.image,
    },
    excluded: items(page.excluded).map((column) => ({
      items: textItems(column.items),
    })),
    relatedSlugs: [
      ...new Set(
        textItems(page.relatedSlugs).filter(Boolean).map(requireTourSlug),
      ),
    ],
  };
}

function requireTourSlug(slug: string) {
  if (slug.length > maxTourSlugLength || !tourSlugPattern.test(slug)) {
    throw new BadRequestException('Invalid tour slug');
  }

  return slug;
}

function trim(text: string | undefined, maxLength = 5_000) {
  const value = text?.trim() ?? '';

  if (value.length > maxLength) {
    throw new BadRequestException('Tour text exceeds the maximum length');
  }

  return value;
}

function items<T>(values: T[] | undefined, maxLength = 100) {
  if (values && values.length > maxLength) {
    throw new BadRequestException('Tour section has too many entries');
  }

  return values ?? [];
}

function textItems(values: string[] | undefined) {
  return items(values).map((value) => trim(value));
}
