import { BadRequestException } from '@nestjs/common';

import {
  TOUR_PAGE_LIMITS,
  TOUR_SLUG_PATTERN,
} from '@common/constants/tour.constants';
import type { ContentData } from '@common/interfaces/website-content/website-content';

const MAX_FEATURED_TOURS = 6;

function isText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max;
}

function isTextRecord(value: unknown) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).length <= 100 &&
    Object.entries(value).every(
      ([key, item]) => isText(key, 100) && isText(item, 16000),
    )
  );
}

function isSafeHref(href: string) {
  return (
    !/[\s\\]/.test(href) &&
    ((href.startsWith('/') && !href.startsWith('//')) ||
      (/^https?:\/\//i.test(href) && URL.canParse(href)))
  );
}

export function validateContentData({
  title,
  slug,
  description,
  blocks,
}: ContentData) {
  if (
    !isText(title, 240) ||
    !isText(slug, 120) ||
    !isText(description, 2000) ||
    !Array.isArray(blocks) ||
    blocks.length > 100
  ) {
    throw new BadRequestException('Invalid website content page');
  }

  const ids = new Set<string>();
  let hasFeatured = false;
  const validated = blocks.map((block) => {
    if (
      !block ||
      !isText(block.id, 100) ||
      !block.id ||
      ids.has(block.id) ||
      !isText(block.type, 80) ||
      !block.type ||
      typeof block.hidden !== 'boolean' ||
      !isText(block.title, 1000) ||
      !isText(block.text, 32000) ||
      !isText(block.image, 2048) ||
      !isTextRecord(block.fields) ||
      !Array.isArray(block.items) ||
      block.items.length > 100 ||
      !block.items.every(isTextRecord) ||
      !Array.isArray(block.links) ||
      block.links.length > 100
    ) {
      throw new BadRequestException('Invalid website content block');
    }

    ids.add(block.id);

    if (block.type === 'featured-retreats') {
      const slugs = block.items.map(({ slug }) => slug);

      if (
        hasFeatured ||
        slugs.length > MAX_FEATURED_TOURS ||
        new Set(slugs).size !== slugs.length ||
        slugs.some(
          (slug) =>
            !isText(slug, TOUR_PAGE_LIMITS.slug) ||
            !TOUR_SLUG_PATTERN.test(slug),
        )
      ) {
        throw new BadRequestException('Invalid featured journeys');
      }

      hasFeatured = true;
    }

    const links = block.links.map((link) => {
      if (
        !link ||
        !isText(link.label, 1000) ||
        !isText(link.pageId, 120) ||
        !isText(link.href, 2048) ||
        (link.href && !isSafeHref(link.href)) ||
        (link.href && link.pageId)
      ) {
        throw new BadRequestException('Invalid website content link');
      }

      return { label: link.label, pageId: link.pageId, href: link.href };
    });

    return {
      id: block.id,
      type: block.type,
      hidden: block.hidden,
      title: block.title,
      text: block.text,
      image: block.image,
      fields: block.fields,
      items: block.items,
      links,
    };
  });

  return { title, slug, description, blocks: validated };
}
