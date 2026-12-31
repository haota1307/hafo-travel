import { TOUR_PAGE_LIMITS } from '@common/constants/tour.constants';
import { reservedTourSlugs } from '@booking/catalog/catalog.constants';

const maxSlugAttempts = 10_000;

function toTourSlug(title: string) {
  return title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function fitTourSlug(base: string, suffix = '') {
  const prefix = base.slice(0, TOUR_PAGE_LIMITS.slug - suffix.length);

  return prefix.replace(/-+$/, '') + suffix;
}

export function* tourSlugCandidates(title: string) {
  const base = toTourSlug(title) || 'hanh-trinh';

  for (let index = 1; index <= maxSlugAttempts; index += 1) {
    const suffix = index === 1 ? '' : `-${index}`;
    const slug = fitTourSlug(base, suffix);

    if (!reservedTourSlugs.has(slug)) {
      yield slug;
    }
  }
}

export function publicTourPath(
  publicId: number,
  slug: string,
  title: string | null,
) {
  const localizedSlug = fitTourSlug(toTourSlug(title ?? ''));

  return `/retreats/${localizedSlug || slug}-${publicId}`;
}
