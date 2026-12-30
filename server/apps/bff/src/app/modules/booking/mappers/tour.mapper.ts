import type {
  PublicTourDetail,
  PublicTourListResponse,
  TourDetail,
  TourPage,
} from '@common/interfaces/grpc/booking/v1/booking';

function mapPage(page: TourPage): TourPage {
  return {
    ...page,
    coverImage: page.coverImage ?? undefined,
    program: page.program ?? undefined,
    food: page.food ?? undefined,
    team: page.team.map((member) => ({
      ...member,
      image: member.image ?? undefined,
    })),
    meeting: page.meeting
      ? { ...page.meeting, image: page.meeting.image ?? undefined }
      : undefined,
    layout: page.layout ?? undefined,
  };
}

export function mapTourDetail(tour: TourDetail): TourDetail {
  return {
    ...tour,
    page: tour.page ? mapPage(tour.page) : undefined,
    agePolicySource: tour.agePolicySource ?? undefined,
    currentAgePolicy: tour.currentAgePolicy ?? undefined,
    guestAgeRules: tour.guestAgeRules ?? undefined,
  };
}

export function mapPublicTourDetail(tour: PublicTourDetail): PublicTourDetail {
  return {
    ...tour,
    page: tour.page ? mapPage(tour.page) : undefined,
    guestAgeRules: tour.guestAgeRules ?? undefined,
  };
}

export function mapPublicTourList(
  tours: PublicTourListResponse,
): PublicTourListResponse {
  return {
    total: tours.total,
    items: tours.items.map((tour) => ({
      ...tour,
      image: tour.image ?? undefined,
    })),
  };
}
