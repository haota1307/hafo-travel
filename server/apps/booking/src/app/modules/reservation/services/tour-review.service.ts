import { BadRequestException, Injectable } from '@nestjs/common';
import { isIn, isUUID } from 'class-validator';

import {
  TOUR_REVIEW_LIMITS,
  TOUR_REVIEW_SORT_FIELDS,
  TOUR_REVIEW_MODERATION_ACTIONS,
  TOUR_REVIEW_STATUSES,
} from '@common/constants/booking.constants';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import type {
  TourReviewListQuery,
  ReplyToTourReviewRequest,
  ModerateTourReviewRequest,
  CustomerBookingIdRequest,
  SubmitTourReviewRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  requireTourLocale,
  requireBookingId,
  requireListRange,
  requireListSort,
} from '@booking/common/booking.validation';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import { ReservationReadRepository } from '@booking/reservation/repositories/reservation-read.repository';
import { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';
import {
  requireCustomerBooking,
  requireFilterDates,
} from '@booking/reservation/validators/booking-input';

@Injectable()
export class TourReviewService {
  constructor(
    private readonly bookings: ReservationRepository,
    private readonly queries: ReservationReadRepository,
    private readonly media: TourMediaService,
  ) {}

  private async validateTourReview(
    {
      id,
      locale,
      customerUserId,
      rating,
      comment = '',
      mediaIds = [],
    }: SubmitTourReviewRequest,
    context: GrpcCallContext,
  ) {
    const ids = mediaIds.map((id) => id.toLowerCase());

    if (
      !Number.isInteger(rating) ||
      rating < TOUR_REVIEW_LIMITS.minRating ||
      rating > TOUR_REVIEW_LIMITS.maxRating ||
      ids.length > TOUR_REVIEW_LIMITS.maxImages ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !isUUID(id, '4')) ||
      Array.from(comment).length > TOUR_REVIEW_LIMITS.maxCommentLength
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return {
      ...requireCustomerBooking({ id, locale, customerUserId }),
      rating,
      comment: comment.trim(),
      images: await Promise.all(
        ids.map((mediaId) =>
          this.media.confirmReviewImage(mediaId, customerUserId, context),
        ),
      ),
    };
  }

  async submitTourReview(
    request: SubmitTourReviewRequest,
    context: GrpcCallContext,
  ) {
    return this.bookings.submitTourReview(
      await this.validateTourReview(request, context),
      context,
    );
  }

  async updateTourReview(
    request: SubmitTourReviewRequest,
    context: GrpcCallContext,
  ) {
    return this.bookings.updateTourReview(
      await this.validateTourReview(request, context),
      context,
    );
  }

  deleteTourReview(
    request: CustomerBookingIdRequest,
    context: GrpcCallContext,
  ) {
    return this.bookings.deleteTourReview(
      requireCustomerBooking(request),
      context,
    );
  }

  replyToTourReview({ id, reply }: ReplyToTourReviewRequest) {
    if (!reply?.trim()) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.bookings.replyToTourReview(requireBookingId(id), reply.trim());
  }

  moderateTourReview({ id, action, reason }: ModerateTourReviewRequest) {
    if (!isIn(action, TOUR_REVIEW_MODERATION_ACTIONS) || !reason?.trim()) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.bookings.moderateTourReview(
      requireBookingId(id),
      action,
      reason.trim(),
    );
  }

  listTourReviews(query: TourReviewListQuery) {
    const { page = 1, limit = 10, search = '', tourId, status, rating } = query;
    requireListRange(page, limit, search);

    const sort = requireListSort(
      TOUR_REVIEW_SORT_FIELDS,
      query.sortBy,
      query.sortOrder,
    );

    if (
      (status !== undefined && !isIn(status, TOUR_REVIEW_STATUSES)) ||
      (rating !== undefined &&
        (rating < TOUR_REVIEW_LIMITS.minRating ||
          rating > TOUR_REVIEW_LIMITS.maxRating))
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    requireFilterDates(query.createdFrom, query.createdTo);

    return this.queries.listTourReviews({
      ...query,
      ...sort,
      locale: requireTourLocale(query.locale),
      tourId: tourId === undefined ? undefined : requireBookingId(tourId),
      page,
      limit,
      search: search.trim(),
    });
  }
}
