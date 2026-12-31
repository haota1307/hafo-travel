import { BadRequestException, NotFoundException } from '@nestjs/common';
import { maxLength as isWithinLength } from 'class-validator';
import {
  requireBookingId,
  requireDistinctBookingIds,
} from '@booking/common/booking.validation';

import {
  TOUR_BLOCK_KINDS,
  TOUR_HERO_LAYOUTS,
  TOUR_LAYOUT_LIMITS,
  TOUR_RICH_LINE_STYLES,
  TOUR_SINGLETON_BLOCK_KINDS,
  TOUR_PAGE_LIMITS,
  TOUR_SLUG_PATTERN,
} from '@common/constants/tour.constants';
import type {
  TourBlock,
  TourGuestAgeRules,
  TourLayout,
  TourPage,
} from '@common/interfaces/grpc/booking/v1/booking';

const maxSignedInteger = 0x7fffffff;

export function validateTourAges(
  guestAgeRules?: TourGuestAgeRules,
  agePolicyId?: string,
) {
  if (agePolicyId !== undefined) {
    requireBookingId(agePolicyId);
  }

  if (
    guestAgeRules &&
    (!Number.isInteger(guestAgeRules.childMinAge) ||
      !Number.isInteger(guestAgeRules.adultMinAge) ||
      guestAgeRules.childMinAge < 1 ||
      guestAgeRules.adultMinAge <= guestAgeRules.childMinAge ||
      guestAgeRules.adultMinAge > maxSignedInteger)
  ) {
    throw new BadRequestException('Invalid tour guest age rules');
  }
}

export function requirePublicTourIdentifier(slug: string, publicId?: number) {
  if (publicId !== undefined) {
    if (
      !Number.isInteger(publicId) ||
      publicId < 1 ||
      publicId > maxSignedInteger
    ) {
      throw new NotFoundException('Tour not found');
    }

    return publicId;
  }

  if (!slug || !isTourSlug(slug)) {
    throw new NotFoundException('Tour not found');
  }

  return slug;
}

export function normalizeTitle(text: string) {
  return trim(text, TOUR_PAGE_LIMITS.title);
}

export function requireTourDuration(days: number, nights?: number) {
  if (
    !Number.isInteger(days) ||
    days < 1 ||
    days > TOUR_PAGE_LIMITS.durationDays ||
    (nights !== undefined &&
      (!Number.isInteger(nights) ||
        nights < 0 ||
        nights > TOUR_PAGE_LIMITS.durationNights))
  ) {
    throw new BadRequestException('Invalid tour duration');
  }

  return days;
}

export function normalizeTourPage(page: TourPage): TourPage {
  const { program, food, meeting, layout } = page;

  if (page.durationDays !== undefined) {
    requireTourDuration(page.durationDays, page.durationNights);
  }

  return {
    title: normalizeTitle(page.title),
    description: trim(page.description),
    headline: textItems(page.headline, TOUR_PAGE_LIMITS.title),
    locationLabel: normalizeTitle(page.locationLabel),
    destinationIds: requireDistinctBookingIds(
      page.destinationIds ?? [],
      'Duplicate destination IDs',
    ),
    durationDays: page.durationDays,
    durationNights: page.durationNights,
    dates: trim(page.dates, TOUR_PAGE_LIMITS.title),
    guests: trim(page.guests, TOUR_PAGE_LIMITS.title),
    images: items(page.images, TOUR_PAGE_LIMITS.images),
    coverImage: page.coverImage,
    cardTitle: textItems(page.cardTitle, TOUR_PAGE_LIMITS.title),
    cardProperties: items(page.cardProperties).map(({ label, detail }) => ({
      label: trim(label, TOUR_PAGE_LIMITS.title),
      detail: trim(detail, TOUR_PAGE_LIMITS.title),
    })),
    about: textItems(page.about),
    included: items(page.included, TOUR_PAGE_LIMITS.columns).map((column) => ({
      items: items(column.items).map(({ icon, label }) => ({
        icon: trim(icon, TOUR_PAGE_LIMITS.icon),
        label: trim(label, TOUR_PAGE_LIMITS.title),
      })),
    })),
    special: textItems(page.special),
    program: program && {
      checkIn: trim(program.checkIn, TOUR_PAGE_LIMITS.title),
      checkOut: trim(program.checkOut, TOUR_PAGE_LIMITS.title),
      description: textItems(program.description),
    },
    schedule: items(page.schedule).map(({ time, description }) => ({
      time: trim(time, TOUR_PAGE_LIMITS.title),
      description: trim(description),
    })),
    scheduleDescription: textItems(page.scheduleDescription),
    itinerary: items(page.itinerary, TOUR_PAGE_LIMITS.durationDays).map(
      ({ title, description }) => ({
        title: trim(title, TOUR_PAGE_LIMITS.title),
        description: trim(description),
      }),
    ),
    food: food && {
      description: textItems(food.description),
      meals: textItems(food.meals),
      diets: textItems(food.diets),
      images: items(food.images, TOUR_PAGE_LIMITS.foodImages),
    },
    team: items(page.team, TOUR_PAGE_LIMITS.teamMembers).map(
      ({ name, role, bio, image }) => ({
        name: trim(name, TOUR_PAGE_LIMITS.title),
        role: trim(role, TOUR_PAGE_LIMITS.title),
        bio: textItems(bio),
        image,
      }),
    ),
    meeting: meeting && {
      address: textItems(meeting.address),
      description: textItems(meeting.description),
      image: meeting.image,
    },
    excluded: items(page.excluded, TOUR_PAGE_LIMITS.columns).map((column) => ({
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

function normalizeBlockId({ kind, id }: TourBlock) {
  if (!TOUR_BLOCK_KINDS.some((value) => value === kind)) {
    throw new BadRequestException('TOUR_LAYOUT_INVALID');
  }

  if (!TOUR_SINGLETON_BLOCK_KINDS.some((value) => value === kind)) {
    return requireBookingId(id, 'TOUR_LAYOUT_INVALID');
  }

  if (id !== kind) {
    throw new BadRequestException('TOUR_LAYOUT_INVALID');
  }

  return id;
}

function blockImageLimit(kind: string) {
  if (kind === 'gallery') {
    return TOUR_LAYOUT_LIMITS.galleryImages;
  }

  return kind === 'image' || kind === 'image-text' ? 1 : 0;
}

function normalizeTourBlock(block: TourBlock): TourBlock {
  const { kind, variant } = block;
  const id = normalizeBlockId(block);
  const validVariant =
    kind === 'image-text'
      ? variant === 'left' || variant === 'right'
      : variant === '';

  if (!validVariant) {
    throw new BadRequestException('TOUR_LAYOUT_INVALID');
  }

  const text = normalizeBlockText(block);
  const imageLimit = blockImageLimit(kind);
  const dayLimit = kind === 'itinerary' ? TOUR_PAGE_LIMITS.durationDays : 0;

  return {
    id,
    kind,
    hidden: block.hidden,
    title: normalizeTitle(block.title),
    variant,
    text,
    images: items(block.images, imageLimit),
    caption: trim(block.caption, imageLimit ? TOUR_PAGE_LIMITS.text : 0),
    days: items(block.days, dayLimit).map(({ title, description }) => ({
      title: normalizeTitle(title),
      description: trim(description, TOUR_PAGE_LIMITS.text),
    })),
  };
}

function normalizeBlockText({ kind, text }: TourBlock) {
  const textLimit =
    kind === 'text' || kind === 'image-text' ? TOUR_LAYOUT_LIMITS.richLines : 0;
  let textLength = 0;

  return items(text, textLimit).map(({ style, runs }) => {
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

function isTourSlug(slug: string) {
  return slug.length <= TOUR_PAGE_LIMITS.slug && TOUR_SLUG_PATTERN.test(slug);
}

function requireTourSlug(slug: string) {
  if (!isTourSlug(slug)) {
    throw new BadRequestException('Invalid tour slug');
  }

  return slug;
}

function trim(
  text: string | undefined,
  maxLength: number = TOUR_PAGE_LIMITS.text,
) {
  const value = text?.trim() ?? '';

  if (!isWithinLength(value, maxLength)) {
    throw new BadRequestException('Tour text exceeds the maximum length');
  }

  return value;
}

function items<T>(
  values: T[] | undefined,
  maxLength: number = TOUR_PAGE_LIMITS.entries,
) {
  if (values && values.length > maxLength) {
    throw new BadRequestException('Tour section has too many entries');
  }

  return values ?? [];
}

function textItems(
  values: string[] | undefined,
  maxLength: number = TOUR_PAGE_LIMITS.text,
) {
  return items(values).map((value) => trim(value, maxLength));
}
