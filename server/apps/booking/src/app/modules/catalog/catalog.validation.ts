import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';

import {
  TOUR_BLOCK_KINDS,
  TOUR_HERO_LAYOUTS,
  TOUR_LAYOUT_LIMITS,
  TOUR_RICH_LINE_STYLES,
  TOUR_SINGLETON_BLOCK_KINDS,
} from '@common/constants/tour.constants';
import type {
  TourBlock,
  TourLayout,
  TourPage,
} from '@common/interfaces/grpc/booking/v1/booking';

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
  const { program, food, meeting, layout } = page;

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
    layout: layout ? normalizeTourLayout(layout) : undefined,
  };
}

function normalizeTourLayout(layout: TourLayout): TourLayout {
  if (!TOUR_HERO_LAYOUTS.some((hero) => hero === layout.hero)) {
    throw new BadRequestException('TOUR_LAYOUT_INVALID');
  }

  const blocks = items(layout.blocks, TOUR_LAYOUT_LIMITS.blocks).map(
    normalizeTourBlock,
  );
  const ids = new Set(blocks.map(({ id }) => id));

  if (ids.size !== blocks.length) {
    throw new BadRequestException('TOUR_LAYOUT_INVALID');
  }

  return { hero: layout.hero, relatedHidden: layout.relatedHidden, blocks };
}

function normalizeTourBlock(block: TourBlock): TourBlock {
  const { id, kind, variant } = block;
  const singleton = TOUR_SINGLETON_BLOCK_KINDS.some((value) => value === kind);
  const textLimit =
    kind === 'text' || kind === 'image-text' ? TOUR_LAYOUT_LIMITS.richLines : 0;
  const imageLimit =
    kind === 'gallery'
      ? TOUR_LAYOUT_LIMITS.galleryImages
      : Number(kind === 'image' || kind === 'image-text');
  const dayLimit = kind === 'itinerary' ? maxTourDuration : 0;

  if (
    !TOUR_BLOCK_KINDS.some((value) => value === kind) ||
    (singleton ? id !== kind : !isUUID(id, '4')) ||
    (kind === 'image-text'
      ? variant !== 'left' && variant !== 'right'
      : variant !== '')
  ) {
    throw new BadRequestException('TOUR_LAYOUT_INVALID');
  }

  let textLength = 0;
  const text = items(block.text, textLimit).map(({ style, runs }) => {
    if (!TOUR_RICH_LINE_STYLES.some((value) => value === style)) {
      throw new BadRequestException('TOUR_LAYOUT_INVALID');
    }

    return {
      style,
      runs: items(runs, TOUR_LAYOUT_LIMITS.runsPerLine).map((run) => {
        textLength += run.text.length;

        if (
          run.text.length > TOUR_LAYOUT_LIMITS.runText ||
          textLength > TOUR_LAYOUT_LIMITS.blockText
        ) {
          throw new BadRequestException('Tour text exceeds the maximum length');
        }

        return { ...run, href: normalizeRichLink(run.href) };
      }),
    };
  });

  return {
    id: singleton ? id : id.toLowerCase(),
    kind,
    hidden: block.hidden,
    title: normalizeTitle(block.title),
    variant,
    text,
    images: items(block.images, imageLimit),
    caption: trim(block.caption, imageLimit ? 4_000 : 0),
    days: items(block.days, dayLimit).map(({ title, description }) => ({
      title: normalizeTitle(title),
      description: trim(description, 4_000),
    })),
  };
}

function normalizeRichLink(value: string) {
  const href = trim(value, TOUR_LAYOUT_LIMITS.link);

  if (!href) {
    return href;
  }

  const hasInvalidCharacter = Array.from(href).some(
    (character) =>
      character.charCodeAt(0) <= 32 ||
      character === '\\' ||
      character.charCodeAt(0) === 127,
  );
  const isInternal = href.startsWith('/') && !href.startsWith('//');
  const isExternal = /^https?:\/\//i.test(href) && URL.canParse(href);

  if (hasInvalidCharacter || (!isInternal && !isExternal)) {
    throw new BadRequestException('TOUR_LINK_INVALID');
  }

  return href;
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
