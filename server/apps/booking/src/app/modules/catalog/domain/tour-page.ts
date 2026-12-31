import type { TourPage } from '@common/interfaces/grpc/booking/v1/booking';

export function initialTourDraft(
  title: string,
  locationLabel: string,
  days: number,
  destinationIds: string[],
  durationNights?: number,
): TourPage {
  const introduction = `Gợi ý hành trình khám phá ${locationLabel}. Lịch trình và trải nghiệm sẽ được trao đổi theo nhu cầu của bạn.`;

  return {
    title,
    description: introduction,
    headline: [title],
    locationLabel,
    destinationIds,
    durationDays: days,
    durationNights,
    dates: '',
    guests: '',
    images: [],
    cardTitle: [title],
    cardProperties: [{ label: locationLabel, detail: '' }],
    about: [introduction],
    included: [],
    special: [],
    schedule: [],
    scheduleDescription: [],
    itinerary: Array.from({ length: days }, (_, index) => ({
      title: `Ngày ${index + 1}`,
      description: '',
    })),
    team: [],
    excluded: [],
    relatedSlugs: [],
  };
}

export function canPublishTourPage(page: TourPage) {
  const hasVisibleIntroduction =
    !page.layout ||
    page.layout.blocks.some(({ kind, hidden }) => kind === 'about' && !hidden);

  return Boolean(
    page.title &&
    page.locationLabel &&
    page.about.some(Boolean) &&
    hasVisibleIntroduction &&
    (page.coverImage || page.images.length),
  );
}
