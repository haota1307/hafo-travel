import { BadRequestException } from '@nestjs/common';

import type { ContentLocale } from '@common/interfaces/website-content/website-content';

export function draftPageSlug(title: string) {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function pageReservationKey(locale: ContentLocale, slug: string) {
  return `${locale}:${slug}`;
}

export function reservePageSlug(
  reservations: string[],
  locale: ContentLocale,
  slug: string,
) {
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new BadRequestException('Invalid slug');
  }

  const key = pageReservationKey(locale, slug);

  if (!reservations.includes(key)) {
    reservations.push(key);
  }
}
