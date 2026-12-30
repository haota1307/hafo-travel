import { randomUUID } from 'node:crypto';

import { status } from '@grpc/grpc-js';
import { of, throwError } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { TourEntity } from '@common/entities/tour.entity';
import { TourLocaleEntity } from '@common/entities/tour-locale.entity';
import type {
  Booking,
  CustomerBookingDetail,
  CustomerBookingsList,
  CustomerTourReview,
  DepartureReadiness,
  PublicTourListResponse,
  PublicTourReviewsResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import { DepartureReadinessController } from '@bff/booking/controllers/departure-readiness.controller';
import { ReviewsController } from '@bff/booking/controllers/reviews.controller';
import { PublicToursController } from '@bff/booking/controllers/public-tours.controller';
import { MediaController } from '@bff/media/controllers/media.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureReadinessRpcController } from '@booking/departure-operations/controllers/departure-readiness.controller';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

describePostgres('customer bookings over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture({ entities: [TourEntity, TourLocaleEntity] });
  const owners = new Map<string, string>();
  const media = {
    provide: GRPC_SERVICES.MEDIA_SERVICE,
    useValue: {
      getService: () => ({
        createUpload: ({ actorUserId }: { actorUserId: string }) => {
          const mediaId = randomUUID();

          owners.set(mediaId, actorUserId);

          return of({ mediaId });
        },
        confirmUpload: ({
          actorUserId,
          mediaId,
        }: {
          actorUserId: string;
          mediaId: string;
        }) =>
          owners.get(mediaId) === actorUserId
            ? of({
                mediaId,
                url: `https://example.com/${mediaId}.png`,
                format: 'png',
              })
            : throwError(() => ({
                code: status.NOT_FOUND,
                details: 'Media upload not found',
              })),
      }),
    },
  };
  const initialTime = new Date('2029-12-01T03:00:00.000Z');
  let now = initialTime;
  let base: string;

  beforeAll(async () => {
    await fixture.initialize();

    base = await fixture.start({
      now: () => now,
      rpc: {
        controllers: [
          CatalogController,
          DepartureOperationsRpcController,
          DepartureReadinessRpcController,
        ],
        providers: [
          CatalogService,
          CatalogRepository,
          DepartureOperationsRepository,
          DepartureOperatorRepository,
          DepartureOperationsService,
          media,
        ],
      },
      http: {
        controllers: [
          CustomerBookingsController,
          DepartureOperationsController,
          DepartureReadinessController,
          PublicToursController,
          ReviewsController,
          MediaController,
        ],
        providers: [
          media,
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: {
              getService: () => ({
                listReviewAuthors: ({ userIds }: { userIds: string[] }) =>
                  of({
                    items: userIds.map((userId) => ({
                      userId,
                      fullName:
                        userId === 'reviewer-a'
                          ? 'Nguyễn Văn Hải'
                          : 'an@example.com',
                      avatarUrl: 'https://example.com/avatar.png',
                    })),
                  }),
              }),
            },
          },
        ],
      },
      roleName: (request) =>
        request.get('x-test-actor') ? 'client' : 'administrator',
      permissions: (request) => {
        const actor = request.get('x-test-actor');
        const read = ['UI:dashboard/reviews', 'review.get_all'];

        if (actor === 'review-responder') {
          return [...read, 'review.reply'];
        }
        if (actor === 'review-moderator') {
          return [...read, 'review.moderate'];
        }
        if (actor === 'review-reader') {
          return read;
        }

        return actor
          ? []
          : [
              'UI:dashboard/bookings',
              'booking.create',
              'booking.confirm',
              'UI:dashboard/departure-operations',
              'departure_operation.get_all',
              'departure_operation.get_detail',
              'departure_operation.update',
              'departure_operation.attendance',
              'departure_operation.confirm',
              'departure_operation.reopen',
            ];
      },
    });
  }, 20_000);

  beforeEach(() => {
    now = initialTime;
  });

  afterAll(fixture.close, 20_000);

  async function bookTrip(
    departureId: string,
    customerUserId: string,
    confirm = true,
  ) {
    const response = await fixture.create({
      ...fixture.body,
      departureId,
      customerUserId,
      passengers: [{ name: 'Minh', ageGroup: 'adult' }],
    });

    expect(response.status).toBe(201);
    const { id } = (await response.json()) as Booking;

    if (confirm) {
      const confirmed = await fetch(
        `${base}/bookings/${id}/confirm?locale=en`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ note: 'Confirmed by phone' }),
        },
      );

      expect(confirmed.status).toBe(201);
    }

    return id;
  }

  async function reviewBooking(
    departureId: string,
    customerUserId: string,
    confirm = true,
  ) {
    const id = await bookTrip(departureId, customerUserId, confirm);

    await fixture.postgres.query(
      `INSERT INTO departure_attendance
        (id, departure_id, booking_id, row_key, status, actor_user_id, occurred_at)
       VALUES ($1, $2, $3, 'adult-1', 'present', 'staff', now())`,
      [randomUUID(), departureId, id],
    );

    return id;
  }

  function submitReview(
    id: string,
    actor: string,
    body: object,
    method = 'POST',
  ) {
    return fetch(`${base}/account/bookings/${id}/review?locale=vi`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(actor
          ? { 'x-test-actor': actor }
          : { 'x-test-unauthenticated': '1' }),
      },
      body: JSON.stringify(body),
    });
  }

  function setOperation(departureId: string, status = 'completed') {
    return fixture.postgres.query(
      "UPDATE departures SET status='closed', operation_status=$2 WHERE id=$1",
      [departureId, status],
    );
  }

  async function publishedTrip(
    slug: string,
    capacity = 10,
    tourId = randomUUID(),
  ) {
    await fixture.postgres.query('INSERT INTO tours (id,slug) VALUES ($1,$2)', [
      tourId,
      slug,
    ]);
    await fixture.postgres.query(
      `INSERT INTO tour_locales (tour_id,locale,version,draft_page,published_page,published_at)
      SELECT $1,locale,1,'{}',jsonb_build_object('title',$2::text),now() FROM unnest(ARRAY['vi','en']) AS locale`,
      [tourId, slug],
    );

    return fixture.departure(capacity, '2030-01-12', 0, 0, 'open', tourId);
  }

  async function publicReviews(slug: string, query: string) {
    const response = await fetch(
      `${base}/public/tours/${slug}/reviews?${query}`,
      { headers: { 'x-test-unauthenticated': '1' } },
    );
    expect(response.status).toBe(200);

    return response.json() as Promise<PublicTourReviewsResponse>;
  }

  async function uploadReviewPhoto(actor: string) {
    const response = await fetch(`${base}/media/reviews/uploads`, {
      method: 'POST',
      headers: { 'x-test-actor': actor, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mimeType: 'image/png', bytes: 512 }),
    });

    expect(response.status).toBe(201);
    const { mediaId } = (await response.json()) as { mediaId: string };

    return mediaId;
  }

  it('restricts the review dashboard to readers without granting booking access', async () => {
    const url = `${base}/reviews?locale=vi`;
    const headers = { 'x-test-actor': 'review-reader' };

    expect((await fetch(url)).status).toBe(403);
    expect(
      (await fetch(url, { headers: { 'x-test-unauthenticated': '1' } })).status,
    ).toBe(401);
    expect((await fetch(url, { headers })).status).toBe(200);
    expect(
      (await fetch(`${base}/bookings/${randomUUID()}?locale=vi`, { headers }))
        .status,
    ).toBe(403);
  });

  it('restricts moderation to moderators and removes hidden reviews from public ratings in both languages', async () => {
    const departure = await publishedTrip('moderated');
    const first = await reviewBooking(departure, 'first');
    const second = await reviewBooking(departure, 'second');
    await setOperation(departure);
    await submitReview(first, 'first', { rating: 5 });

    const original = { rating: 3, comment: 'moderation-test' };
    const response = await submitReview(second, 'second', original);
    const { id } = (await response.json()) as CustomerTourReview;
    const reason = 'Contains personal details';
    const moderate = (actor: string, action: string, note: string) =>
      fetch(`${base}/reviews/${id}/moderation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-actor': actor },
        body: JSON.stringify({
          action,
          reason: note,
          rating: 1,
          comment: 'tampered',
        }),
      });
    const moderator = 'review-moderator';
    const read = async () =>
      (
        await fetch(`${base}/account/bookings/${second}?locale=vi`, {
          headers: { 'x-test-actor': 'second' },
        })
      ).json();
    const dashboard = async (status: string) =>
      (
        await fetch(
          `${base}/reviews?locale=en&search=moderation-test&status=${status}`,
          {
            headers: { 'x-test-actor': moderator },
          },
        )
      ).json();

    for (const actor of ['review-reader', 'review-responder']) {
      expect((await moderate(actor, 'hide', reason)).status).toBe(403);
    }

    expect((await moderate(moderator, 'hide', ' ')).status).toBe(400);
    expect(
      (await submitReview(second, moderator, { rating: 1 }, 'PATCH')).status,
    ).toBe(404);

    for (const locale of ['vi', 'en']) {
      expect(
        await publicReviews('moderated', `locale=${locale}`),
      ).toMatchObject({
        summary: { total: 2, average: 4, distribution: [0, 0, 1, 0, 1] },
      });
    }

    expect((await moderate(moderator, 'hide', reason)).status).toBe(201);
    const hidden = { ...original, status: 'hidden', moderationReason: reason };
    expect(await read()).toMatchObject({ review: hidden });
    expect(await dashboard('hidden')).toMatchObject({ items: [hidden] });

    for (const locale of ['vi', 'en']) {
      expect(
        await publicReviews('moderated', `locale=${locale}`),
      ).toMatchObject({
        summary: { total: 1, average: 5, distribution: [0, 0, 0, 0, 1] },
        items: [{ rating: 5 }],
      });
    }

    await submitReview(first, 'first', {}, 'DELETE');

    for (const locale of ['vi', 'en']) {
      expect(await publicReviews('moderated', `locale=${locale}`)).toEqual({
        summary: { total: 0, distribution: [0, 0, 0, 0, 0] },
        items: [],
      });
    }

    const changed = { rating: 4, comment: 'moderation-test edited' };
    const pending = {
      ...changed,
      status: 'pending_review',
      moderationReason: reason,
    };
    const edit = await submitReview(second, 'second', changed, 'PATCH');

    expect(await edit.json()).toMatchObject(pending);
    expect(await read()).toMatchObject({ review: pending });
    expect(await dashboard('pending_review')).toMatchObject({
      items: [pending],
    });
    expect((await moderate(moderator, 'restore', ' ')).status).toBe(400);
    expect(await publicReviews('moderated', 'locale=vi')).toMatchObject({
      items: [],
    });

    const restored = 'Details removed';
    expect((await moderate(moderator, 'restore', restored)).status).toBe(201);
    expect(await dashboard('public')).toMatchObject({
      items: [{ ...changed, status: 'public', moderationReason: restored }],
    });
    expect(await read()).toMatchObject({
      review: { ...changed, status: 'public' },
    });

    for (const locale of ['vi', 'en']) {
      const visible = await publicReviews('moderated', `locale=${locale}`);
      expect(visible).toMatchObject({
        summary: { total: 1, average: 4, distribution: [0, 0, 0, 1, 0] },
        items: [changed],
      });
      expect(visible.items[0]).not.toHaveProperty('moderationReason');
    }
  });

  it('keeps the organizer reply with its visible review without changing the guest submission or rating', async () => {
    const departure = await publishedTrip('reply-tour');
    const booking = await reviewBooking(departure, 'reviewer-a');
    const other = await reviewBooking(departure, 'other-reviewer');
    await setOperation(departure);

    const original = { rating: 3, comment: 'reply-test' };
    const review = await submitReview(booking, 'reviewer-a', original);
    const { id } = (await review.json()) as CustomerTourReview;
    expect(
      (await submitReview(other, 'other-reviewer', { rating: 5 })).status,
    ).toBe(201);

    const reply = 'Cảm ơn bạn!';
    const send = (actor: string, text: string) =>
      fetch(`${base}/reviews/${id}/reply`, {
        method: 'POST',
        headers: { 'x-test-actor': actor, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reply: text }),
      });

    expect((await send('review-reader', reply)).status).toBe(403);
    expect((await send('review-responder', '  ')).status).toBe(400);
    expect((await send('review-responder', reply)).status).toBe(201);
    expect((await send('review-responder', 'Replacement')).status).toBe(409);
    expect(
      (await submitReview(booking, 'review-responder', { rating: 1 }, 'PATCH'))
        .ok,
    ).toBe(false);

    const dashboard = await fetch(
      `${base}/reviews?locale=vi&search=reply-test`,
      {
        headers: { 'x-test-actor': 'review-reader' },
      },
    );
    expect(await dashboard.json()).toMatchObject({
      items: [{ id, ...original, reply }],
    });

    for (const locale of ['vi', 'en']) {
      const result = await publicReviews(
        'reply-tour',
        `locale=${locale}&sort=lowest`,
      );
      expect(result).toMatchObject({
        summary: { total: 2, average: 4, distribution: [0, 0, 1, 0, 1] },
        items: [{ id, ...original, reply }, { rating: 5 }],
      });
      expect(result).not.toHaveProperty('items.1.reply');
    }

    await setOperation(departure, 'departed');
    expect(await publicReviews('reply-tour', 'locale=en')).toMatchObject({
      items: [],
    });
  });

  it('filters the review dashboard, preserves the submitted booking and scores public reviews only', async () => {
    const departure = await publishedTrip('dashboard-tour', 24);
    const second = await publishedTrip('other-tour');
    const actor = 'reviewer-a';
    await reviewBooking(departure, actor);
    const booking = await reviewBooking(departure, actor);
    const other = await reviewBooking(departure, 'reader-b');
    const removed = await reviewBooking(departure, 'removed');
    const suspended = await reviewBooking(second, actor);
    const mediaId = await uploadReviewPhoto(actor);

    await setOperation(departure);
    await setOperation(second);

    for (const [id, user, rating] of [
      [removed, 'removed', 2],
      [suspended, actor, 1],
      [other, 'reader-b', 3],
    ] as const) {
      expect(
        (await submitReview(id, user, { rating, comment: 'dashboard' })).status,
      ).toBe(201);
    }

    expect((await submitReview(removed, 'removed', {}, 'DELETE')).status).toBe(
      204,
    );
    await setOperation(second, 'departed');
    now = new Date('2029-12-01T17:00:00.000Z');
    const response = await submitReview(booking, actor, {
      rating: 5,
      comment: 'dashboard-photo',
      mediaIds: [mediaId],
    });
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as CustomerTourReview;
    const read = async (filters = '') => {
      const res = await fetch(
        `${base}/reviews?locale=en&search=dashboard&${filters}`,
        {
          headers: { 'x-test-actor': 'review-reader' },
        },
      );
      expect(res.status).toBe(200);

      return res.json() as Promise<{
        total: number;
        items: { id: string; tourId: string; rating: number }[];
      }>;
    };

    const result = await read();
    expect(result).toMatchObject({
      total: 3,
      summary: { total: 2, average: 4, distribution: [0, 0, 1, 0, 1] },
    });
    expect(result.items[0]).toMatchObject({
      id,
      bookingId: booking,
      bookingCode: expect.stringMatching(/^DT-/),
      tourTitle: 'dashboard-tour',
      authorName: 'Nguyễn Văn Hải',
      rating: 5,
      comment: 'dashboard-photo',
      status: 'public',
      images: [{ url: `https://example.com/${mediaId}.png` }],
    });
    const tour = 'tourId=' + result.items[0].tourId;
    const dates = 'createdFrom=2029-12-02&createdTo=2029-12-02';
    expect((await read(tour)).total).toBe(2);
    expect((await read('rating=3')).total).toBe(1);
    expect((await read('status=suspended')).items).toMatchObject([
      { bookingId: suspended },
    ]);
    expect((await read(dates)).items).toMatchObject([{ id }]);
    expect(
      (await read(`${tour}&${dates}&rating=5&status=public`)).items,
    ).toMatchObject([{ id }]);
    expect((await read(`${tour}&${dates}&rating=3&status=public`)).total).toBe(
      0,
    );
    expect(
      (await read('sortBy=rating&sortOrder=asc&limit=1&page=2')).items,
    ).toMatchObject([{ rating: 3 }]);
  });

  it('accepts only up to five owned photos and preserves the saved review on rejection', async () => {
    const actor = 'photographer';
    const departure = await publishedTrip('photos');
    const id = await reviewBooking(departure, actor);
    await setOperation(departure);

    const mediaIds = await Promise.all(
      Array.from({ length: 5 }, () => uploadReviewPhoto(actor)),
    );
    const images = mediaIds.map((mediaId) => ({
      mediaId,
      url: `https://example.com/${mediaId}.png`,
    }));
    const sixth = await uploadReviewPhoto(actor);
    const foreign = await uploadReviewPhoto('other');
    const original = { rating: 5, comment: 'a'.repeat(2000) };

    for (const method of ['POST', 'PATCH']) {
      for (const invalid of [[...mediaIds, sixth], [foreign]]) {
        expect(
          (
            await submitReview(
              id,
              actor,
              { rating: 2, mediaIds: invalid },
              method,
            )
          ).status,
        ).toBe(400);
      }

      if (method === 'POST') {
        const response = await submitReview(id, actor, {
          ...original,
          mediaIds,
        });
        expect(response.status).toBe(201);
        expect(await response.json()).toMatchObject({ ...original, images });
      }
    }

    const detail = await fetch(`${base}/account/bookings/${id}?locale=en`, {
      headers: { 'x-test-actor': actor },
    });
    expect(await detail.json()).toMatchObject({
      review: { ...original, images },
    });
  });

  it('filters photos by rating across pages and reflects replacements, removal and suspension', async () => {
    const departure = await publishedTrip('photo-filter', 36);
    const actors = Array.from({ length: 8 }, (_, index) => `photo-${index}`);
    const bookings: string[] = [];

    for (const actor of actors) {
      bookings.push(await reviewBooking(departure, actor));
    }

    await setOperation(departure);

    for (const [index, actor] of actors.entries()) {
      const mediaIds = index === 0 ? [] : [await uploadReviewPhoto(actor)];

      expect(
        (
          await submitReview(bookings[index], actor, {
            rating: index === 1 ? 2 : 4,
            mediaIds,
          })
        ).status,
      ).toBe(201);
    }

    const read = (after = '') =>
      publicReviews(
        'photo-filter',
        `hasImages=true&rating=4${after}`,
      ) as Promise<{ items: { id: string }[]; nextCursor?: string }>;
    const first = await read();
    expect(first.items).toHaveLength(5);
    const second = await read(`&after=${first.nextCursor}`);
    expect(second.items).toHaveLength(1);

    const replace = (mediaIds: string[]) =>
      submitReview(bookings[2], actors[2], { rating: 4, mediaIds }, 'PATCH');
    const mediaId = await uploadReviewPhoto(actors[2]);
    const url = `https://example.com/${mediaId}.png`;
    expect((await replace([mediaId])).status).toBe(200);
    const all = [
      ...(await read()).items,
      ...(await read(`&after=${first.nextCursor}`)).items,
    ];
    expect(all).toContainEqual(expect.objectContaining({ images: [{ url }] }));
    expect((await replace([])).status).toBe(200);
    expect((await read()).nextCursor).toBeUndefined();

    await setOperation(departure, 'departed');
    expect((await read()).items).toEqual([]);
    await setOperation(departure);
    expect(
      (
        await fetch(
          `${base}/account/bookings/${bookings[3]}/review?locale=vi`,
          { method: 'DELETE', headers: { 'x-test-actor': actors[3] } },
        )
      ).status,
    ).toBe(204);
    expect((await read()).items).toHaveLength(4);
  });

  async function ratedTours(query: string) {
    const response = await fetch(
      `${base}/public/tours?sort=rating-desc&${query}`,
      {
        headers: { 'x-test-unauthenticated': '1' },
      },
    );
    expect(response.status).toBe(200);

    return response.json() as Promise<PublicTourListResponse>;
  }

  it('orders all matching tours by public average before pagination, with unrated tours last', async () => {
    await publishedTrip('ranked-unrated');

    for (const [index, rating] of [
      1, 2, 3, 4, 3, 5, 4, 3, 4, 3, 5, 4, 3, 5,
    ].entries()) {
      const departure = await publishedTrip(`ranked-${index}`);
      const actor = `ranked-owner-${index}`;
      const booking = await reviewBooking(departure, actor);
      await setOperation(departure);
      expect((await submitReview(booking, actor, { rating })).status).toBe(201);
    }

    const query = 'locale=vi&q=ranked&minRating=2';
    const first = await ratedTours(`${query}&page=1`);
    expect(first.total).toBe(13);
    expect(first.items.map(({ averageRating }) => averageRating)).toEqual([
      5, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 3,
    ]);
    expect(await ratedTours(`${query}&page=2`)).toMatchObject({
      total: 13,
      items: [{ slug: 'ranked-1', averageRating: 2 }],
    });
    expect(await ratedTours('locale=en&q=ranked&page=2')).toMatchObject({
      total: 15,
      items: [
        { averageRating: 2 },
        { averageRating: 1 },
        { slug: 'ranked-unrated', reviewCount: 0 },
      ],
    });

    for (const minRating of [0, 1.5, 6]) {
      const response = await fetch(
        `${base}/public/tours?minRating=${minRating}`,
      );
      expect(response.status).toBe(400);
    }
  }, 20_000);

  it('updates public card scores and minimum ratings after edits and visibility changes', async () => {
    const departure = await publishedTrip('scored-trip');
    const first = await reviewBooking(departure, 'scored-a');
    const second = await reviewBooking(departure, 'scored-b');
    await setOperation(departure);

    const cards = (locale: string, filter = '') =>
      ratedTours(`locale=${locale}&q=scored-trip&page=1${filter}`);

    await submitReview(first, 'scored-a', { rating: 3 });
    expect(await cards('vi')).toMatchObject({
      total: 1,
      items: [{ averageRating: 3, reviewCount: 1 }],
    });
    expect(await cards('en', '&minRating=5')).toEqual({ total: 0, items: [] });

    await submitReview(first, 'scored-a', { rating: 5 }, 'PATCH');
    expect(await cards('en', '&minRating=5')).toMatchObject({
      total: 1,
      items: [{ averageRating: 5, reviewCount: 1 }],
    });

    await submitReview(second, 'scored-b', { rating: 3 });
    expect(await cards('vi', '&minRating=4')).toMatchObject({
      total: 1,
      items: [{ averageRating: 4, reviewCount: 2 }],
    });
    expect(await cards('vi', '&minRating=5')).toEqual({ total: 0, items: [] });

    await fetch(`${base}/account/bookings/${second}/review?locale=vi`, {
      method: 'DELETE',
      headers: { 'x-test-actor': 'scored-b' },
    });
    expect(await cards('vi')).toMatchObject({
      total: 1,
      items: [{ averageRating: 5, reviewCount: 1 }],
    });

    await setOperation(departure, 'departed');
    expect(await cards('en', '&minRating=1')).toEqual({ total: 0, items: [] });
    const unrated = await cards('en');
    expect(unrated).toMatchObject({ total: 1, items: [{ reviewCount: 0 }] });
    expect(unrated.items[0]).not.toHaveProperty('averageRating');
  });

  it('rechecks each booking after reopening a trip without changing reviews from another departure', async () => {
    const slug = 'reopened-trip';
    const tourId = randomUUID();
    const departure = await publishedTrip(slug, 24, tourId);
    const other = await fixture.departure(
      10,
      '2030-01-10',
      0,
      0,
      'open',
      tourId,
    );
    const previous = await reviewBooking(other, 'traveller');
    const travelling = await bookTrip(departure, 'traveller');
    const corrected = await bookTrip(departure, 'corrected');
    const newAuthor = await bookTrip(departure, 'new-author');
    const hidden = await bookTrip(departure, 'hidden');
    const pending = await bookTrip(departure, 'pending');
    const removed = await bookTrip(departure, 'removed');
    const operations = `${base}/departure-operations/${departure}`;
    const reason = 'Remove private information';

    async function hideReview(booking: string, actor: string) {
      const submission = await submitReview(booking, actor, { rating: 1 });
      expect(submission.status).toBe(201);
      const { id } = (await submission.json()) as CustomerTourReview;
      const response = await fetch(`${base}/reviews/${id}/moderation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'review-moderator',
        },
        body: JSON.stringify({ action: 'hide', reason }),
      });

      expect(response.status).toBe(201);
    }

    async function detail(booking: string, actor: string) {
      const response = await fetch(
        `${base}/account/bookings/${booking}?locale=vi`,
        {
          headers: { 'x-test-actor': actor },
        },
      );
      expect(response.status).toBe(200);

      return response.json() as Promise<CustomerBookingDetail>;
    }

    async function change(action: string, body: object, method = 'POST') {
      const response = await fetch(`${operations}/${action}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      expect({ status: response.status, body: await response.text() }).toEqual({
        status: 204,
        body: '',
      });
    }

    async function depart() {
      const response = await fetch(`${operations}/readiness`);
      expect(response.status).toBe(200);
      const { manifestRevision, unmarkedPassengers } =
        (await response.json()) as DepartureReadiness;

      await change('confirm', {
        manifestRevision,
        confirmedAbsentCount: unmarkedPassengers,
      });
    }

    async function complete() {
      const response = await fetch(`${operations}/tasks`);
      expect(response.status).toBe(200);
      const { completionRevision } = (await response.json()) as {
        completionRevision: string;
      };

      await change('complete', {
        completionRevision,
        collectionsRecorded: true,
        cashReceipted: true,
        hasShortage: false,
        returned: true,
        passengersAccountedFor: true,
        safetyControlled: true,
        emergenciesReceived: true,
        actualReturnAt: '2030-01-12T12:00:00Z',
        outcome: 'planned',
      });
    }

    async function checkScores(
      ratings: number[],
      average: number,
      distribution: number[],
    ) {
      expect(await publicReviews(slug, 'locale=vi&sort=highest')).toMatchObject(
        {
          summary: { total: ratings.length, average, distribution },
          items: ratings.map((rating) => ({ rating })),
        },
      );
      expect(await ratedTours(`locale=en&q=${slug}&page=1`)).toMatchObject({
        total: 1,
        items: [{ averageRating: average, reviewCount: ratings.length }],
      });
      expect((await detail(hidden, 'hidden')).review).toMatchObject({
        status: 'hidden',
        moderationReason: reason,
      });
      expect((await detail(pending, 'pending')).review).toMatchObject({
        status: 'pending_review',
        moderationReason: reason,
        rating: 2,
      });
      expect(await detail(removed, 'removed')).not.toHaveProperty('review');
    }

    await setOperation(other);
    await setOperation(departure, 'gathering');
    await fixture.postgres.query(
      `UPDATE bookings SET data=jsonb_set(data,'{totalVnd}','0') WHERE departure_id=$1`,
      [departure],
    );

    for (const bookingId of [
      travelling,
      corrected,
      newAuthor,
      hidden,
      pending,
      removed,
    ]) {
      await change('attendance', { bookingId, status: 'present' }, 'PUT');
    }

    await depart();
    now = new Date('2030-01-13T00:00:00Z');
    await complete();
    await submitReview(previous, 'traveller', { rating: 4 });
    await submitReview(travelling, 'traveller', { rating: 5 });
    await submitReview(corrected, 'corrected', { rating: 3 });
    await hideReview(hidden, 'hidden');
    await hideReview(pending, 'pending');
    await submitReview(pending, 'pending', { rating: 2 }, 'PATCH');
    await submitReview(removed, 'removed', { rating: 1 });
    expect((await submitReview(removed, 'removed', {}, 'DELETE')).status).toBe(
      204,
    );
    await checkScores([5, 4, 3], 4, [0, 0, 1, 1, 1]);

    await change('reopen-completion', { reason: 'Correct return time' });
    expect(
      (await submitReview(newAuthor, 'new-author', { rating: 2 })).status,
    ).toBe(409);
    await checkScores([4], 4, [0, 0, 0, 1, 0]);
    await complete();
    await checkScores([5, 4, 3], 4, [0, 0, 1, 1, 1]);

    const correction = { reason: 'Correct attendance' };
    await change('reopen-completion', correction);
    await change('reopen', correction);
    await change(
      'attendance',
      { bookingId: corrected, status: 'absent' },
      'PUT',
    );
    await depart();
    await checkScores([4], 4, [0, 0, 0, 1, 0]);
    await complete();
    await checkScores([5, 4], 4.5, [0, 0, 0, 1, 1]);
    expect((await detail(corrected, 'corrected')).review).toMatchObject({
      status: 'suspended',
      rating: 3,
    });
  }, 20_000);

  it('shares only verified, masked reviews and live ratings across published locales', async () => {
    const departureId = await publishedTrip('reviewed');
    const first = await reviewBooking(departureId, 'reviewer-a');
    const second = await reviewBooking(departureId, 'reviewer-b');
    await setOperation(departureId);

    const read = (locale: string) =>
      publicReviews('reviewed', `locale=${locale}`);
    expect(await read('vi')).toEqual({
      summary: { total: 0, distribution: [0, 0, 0, 0, 0] },
      items: [],
    });

    const comment = 'Tuyệt vời!';
    const created = await submitReview(first, 'reviewer-a', {
      rating: 5,
      comment,
    });
    const { id, createdAt } = (await created.json()) as CustomerTourReview;
    await submitReview(second, 'reviewer-b', { rating: 3 });

    for (const locale of ['vi', 'en']) {
      expect(await read(locale)).toEqual({
        summary: { average: 4, total: 2, distribution: [0, 0, 1, 0, 1] },
        items: expect.arrayContaining([
          {
            id,
            createdAt,
            rating: 5,
            comment,
            authorName: 'Nguyễn Văn H.',
            avatarUrl: 'https://example.com/avatar.png',
            images: [],
          },
          {
            id: expect.any(String),
            createdAt: expect.any(String),
            rating: 3,
            comment: '',
            avatarUrl: 'https://example.com/avatar.png',
            images: [],
          },
        ]),
      });
    }

    await submitReview(second, 'reviewer-b', { rating: 1 }, 'PATCH');

    for (const locale of ['vi', 'en']) {
      expect(await read(locale)).toMatchObject({
        summary: { average: 3, total: 2, distribution: [1, 0, 0, 0, 1] },
      });
    }

    await fetch(`${base}/account/bookings/${second}/review?locale=vi`, {
      method: 'DELETE',
      headers: { 'x-test-actor': 'reviewer-b' },
    });
    expect(await read('vi')).toMatchObject({
      summary: { average: 5, total: 1, distribution: [0, 0, 0, 0, 1] },
      items: [{ id }],
    });
    await setOperation(departureId, 'departed');
    expect(await read('en')).toEqual({
      summary: { total: 0, distribution: [0, 0, 0, 0, 0] },
      items: [],
    });
  });

  it('filters public reviews and continues in stable order within one published tour', async () => {
    const departure = await publishedTrip('sorted-reviews', 28);
    const ratings = [1, 5, 2, 3, 5, 4];
    const bookings: { id: string; actor: string; rating: number }[] = [];

    for (const [index, rating] of ratings.entries()) {
      const actor = `author-${index}`;
      const id = await reviewBooking(departure, actor);
      bookings.push({ id, actor, rating });
    }

    await setOperation(departure);

    for (const { id, actor, rating } of bookings) {
      now = new Date(now.getTime() + 1000);
      expect((await submitReview(id, actor, { rating })).status).toBe(201);
    }

    const read = (query: string) =>
      publicReviews('sorted-reviews', query) as Promise<{
        items: { id: string; rating: number }[];
        nextCursor?: string;
      }>;
    const otherDeparture = await publishedTrip('different-tour');
    const otherBooking = await reviewBooking(otherDeparture, 'other-traveller');
    await setOperation(otherDeparture);
    const response = await submitReview(otherBooking, 'other-traveller', {
      rating: 2,
    });
    const { id: otherReviewId } = (await response.json()) as CustomerTourReview;

    expect(await read(`after=${otherReviewId}`)).toMatchObject({
      summary: { total: 6 },
      items: [],
    });
    const first = await read('locale=en');
    expect(first.items.map(({ rating }) => rating)).toEqual([4, 5, 3, 2, 5]);
    const last = await read(`after=${first.nextCursor}`);
    expect(last.items).toMatchObject([{ rating: 1 }]);
    expect(last.nextCursor).toBeUndefined();
    expect(
      new Set([...first.items, ...last.items].map(({ id }) => id)).size,
    ).toBe(6);
    expect(
      (await read('sort=highest')).items.map(({ rating }) => rating),
    ).toEqual([5, 5, 4, 3, 2]);
    expect(
      (await read('sort=lowest')).items.map(({ rating }) => rating),
    ).toEqual([1, 2, 3, 4, 5]);
    expect(await read('rating=5')).toMatchObject({
      summary: { total: 6 },
      items: [{ rating: 5 }, { rating: 5 }],
    });

    for (const query of [
      'rating=6',
      'rating=0',
      'sort=wrong',
      'after=invalid',
    ]) {
      expect(
        (await fetch(`${base}/public/tours/sorted-reviews/reviews?${query}`))
          .status,
      ).toBe(400);
    }

    expect(
      (await fetch(`${base}/public/tours/mountain-tour/reviews`)).status,
    ).toBe(404);
  });

  it('publishes a verified group review for the booking owner and shows it on reload', async () => {
    const actor = 'group-owner';
    const departureId = await fixture.departure();
    const id = await reviewBooking(departureId, actor);
    const review = { rating: 5, comment: 'Cảm ơn hướng dẫn viên!' };
    const headers = { 'x-test-actor': actor };
    const url = `${base}/account/bookings/${id}?locale=en`;

    await setOperation(departureId);
    const list = await fetch(`${base}/account/bookings?locale=vi`, { headers });
    expect(await list.json()).toMatchObject({
      items: [{ id, canReview: true }],
    });
    expect(await (await fetch(url, { headers })).json()).toMatchObject({
      canReview: true,
    });

    const response = await submitReview(id, actor, review);
    expect(response.status).toBe(201);
    const published = await response.json();
    expect(published).toMatchObject({
      ...review,
      id: expect.any(String),
      status: 'public',
    });
    expect(await (await fetch(url, { headers })).json()).toMatchObject({
      canReview: false,
      review: published,
    });
  });

  it('requires the signed-in owner, completed operation and valid attendance on that confirmed booking', async () => {
    const departureId = await fixture.departure(16);
    const owner = 'verified-owner';
    const id = await reviewBooking(departureId, owner);
    const other = await reviewBooking(departureId, 'other-owner');
    const pending = await reviewBooking(departureId, 'pending-owner', false);
    const rating = { rating: 3 };

    await fixture.postgres.query(
      'UPDATE departure_attendance SET invalidated_at = now() WHERE booking_id = $1',
      [other],
    );
    await setOperation(departureId);
    expect((await submitReview(id, '', rating)).status).toBe(401);
    expect(
      (
        await submitReview(id, 'other-owner', {
          ...rating,
          customerUserId: owner,
        })
      ).status,
    ).toBe(404);
    expect((await submitReview(other, 'other-owner', rating)).status).toBe(409);
    expect((await submitReview(pending, 'pending-owner', rating)).status).toBe(
      409,
    );

    await setOperation(departureId, 'departed');
    now = new Date('2031-01-01T00:00:00Z');
    expect((await submitReview(id, owner, rating)).status).toBe(409);
    await setOperation(departureId);
    expect((await submitReview(id, owner, rating)).status).toBe(201);
    await setOperation(departureId, 'departed');
    const detail = await fetch(`${base}/account/bookings/${id}?locale=en`, {
      headers: { 'x-test-actor': owner },
    });

    expect(await detail.json()).toMatchObject({
      canReview: false,
      review: { rating: 3, status: 'suspended' },
    });
  });

  it('accepts one review per owner and departure even across concurrent bookings and repeat trips', async () => {
    const actor = 'returning-owner';
    const departureId = await fixture.departure();
    const first = await reviewBooking(departureId, actor);
    const second = await reviewBooking(departureId, actor);

    await setOperation(departureId);
    const requests = await Promise.all([
      submitReview(first, actor, { rating: 2 }),
      submitReview(second, actor, { rating: 4 }),
    ]);

    expect(requests.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const list = await fetch(`${base}/account/bookings?locale=vi`, {
      headers: { 'x-test-actor': actor },
    });
    expect(await list.json()).toMatchObject({
      items: [{ canReview: false }, { canReview: false }],
    });

    const nextDeparture = await fixture.departure(10, '2030-01-13');
    const nextBooking = await reviewBooking(nextDeparture, actor);

    await setOperation(nextDeparture);
    const response = await submitReview(nextBooking, actor, { rating: 1 });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ rating: 1, comment: '' });
  });

  it('rejects invalid review fields without using the right to submit up to 2000 characters', async () => {
    const actor = 'rating-owner';
    const departureId = await fixture.departure();
    const id = await reviewBooking(departureId, actor);
    const comment = '🌱'.repeat(2000);

    await setOperation(departureId);

    for (const input of [
      {},
      { rating: 0 },
      { rating: 1.5 },
      { rating: 6 },
      { rating: 5, comment: comment + 'a' },
    ]) {
      expect((await submitReview(id, actor, input)).status).toBe(400);
    }

    const response = await submitReview(id, actor, { rating: 5, comment });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ rating: 5, comment });
  });

  it('lets only the owner edit a verified old review in place with the original input limits', async () => {
    const actor = 'old-trip-owner';
    const departureId = await fixture.departure();
    const id = await reviewBooking(departureId, actor);
    const url = `${base}/account/bookings/${id}?locale=en`;
    const headers = { 'x-test-actor': actor };
    const original = { rating: 3, comment: 'Nice' };
    const updated = { rating: 5, comment: 'Great guide!' };

    now = new Date('2036-01-01T00:00:00Z');
    expect(await (await fetch(url, { headers })).json()).toMatchObject({
      canReview: false,
    });
    await setOperation(departureId);
    const created = await submitReview(id, actor, original);
    expect(created.status).toBe(201);
    const review = (await created.json()) as CustomerTourReview;

    expect(
      (await fetch(url, { headers: { 'x-test-actor': 'other' } })).status,
    ).toBe(404);
    expect((await submitReview(id, 'other', updated, 'PATCH')).status).toBe(
      404,
    );

    for (const input of [
      { rating: 0 },
      { rating: 1.5 },
      { rating: 6 },
      { rating: 5, comment: '🌱'.repeat(2001) },
    ]) {
      expect((await submitReview(id, actor, input, 'PATCH')).status).toBe(400);
    }

    expect(await (await fetch(url, { headers })).json()).toMatchObject({
      review,
    });
    const saved = await submitReview(id, actor, updated, 'PATCH');
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ ...review, ...updated });
    expect(await (await fetch(url, { headers })).json()).toMatchObject({
      canReview: false,
      review: { ...review, ...updated },
    });
  });

  it('removes a deleted review without allowing another submission on the same trip', async () => {
    const actor = 'review-delete-owner';
    const departureId = await fixture.departure();
    const id = await reviewBooking(departureId, actor);
    const siblingId = await reviewBooking(departureId, actor);
    const headers = { 'x-test-actor': actor };
    const url = `${base}/account/bookings/${id}`;
    const remove = (user: string) =>
      fetch(`${url}/review?locale=vi`, {
        method: 'DELETE',
        headers: { 'x-test-actor': user },
      });

    await setOperation(departureId);
    expect((await submitReview(id, actor, { rating: 5 })).status).toBe(201);
    expect((await remove('other-owner')).status).toBe(404);
    expect(
      await (await fetch(`${url}?locale=vi`, { headers })).json(),
    ).toMatchObject({
      review: { rating: 5 },
    });

    expect((await remove(actor)).status).toBe(204);
    const list = await fetch(`${base}/account/bookings?locale=vi`, { headers });
    expect(await list.json()).toMatchObject({
      items: [{ canReview: false }, { canReview: false }],
    });
    const detail = await fetch(`${url}?locale=en`, { headers });
    expect(await detail.json()).not.toHaveProperty('review');
    expect((await submitReview(id, actor, { rating: 4 }, 'PATCH')).status).toBe(
      409,
    );

    expect((await submitReview(id, actor, { rating: 5 })).status).toBe(409);
    expect((await submitReview(siblingId, actor, { rating: 5 })).status).toBe(
      409,
    );
  });

  it('opens an owned booking with localized published trip details and a customer-visible history', async () => {
    const { postgres, departure, create, body } = fixture;
    const tourId = randomUUID();
    const itinerary = [
      { title: 'Mountain walk', description: 'Meet the guide' },
    ];

    await postgres.query('INSERT INTO tours (id, slug) VALUES ($1, $2)', [
      tourId,
      'booking-detail-tour',
    ]);
    await postgres.query(
      `INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1, 'en', 1, $2, $3, now()), ($1, 'vi', 1, $2, $4, now())`,
      [
        tourId,
        { title: 'Internal title', itinerary: [{ title: 'Internal plan' }] },
        {
          title: 'Mountain day trip',
          durationDays: 1,
          itinerary,
          meeting: { address: ['Trailhead', 'Gate 3'] },
          layout: {
            blocks: [
              { kind: 'full-program' },
              {
                kind: 'itinerary',
                hidden: true,
                days: [
                  { title: 'Hidden activity', description: 'Hidden details' },
                ],
              },
              { kind: 'location' },
            ],
          },
        },
        { title: 'Tour leo núi', durationDays: 1 },
      ],
    );
    const departureId = await departure(10, '2030-01-12', 0, 0, 'open', tourId);
    const ordered = await create({
      ...body,
      departureId,
      customerUserId: 'detail-owner',
      passengers: [
        {
          name: 'Nguyễn Minh',
          ageGroup: 'adult',
          note: 'Passenger internal note',
        },
      ],
    });

    expect(ordered.status).toBe(201);
    const { id, code } = (await ordered.json()) as Booking;
    const url = `${base}/account/bookings/${id}`;

    expect(
      (
        await fetch(`${url}?locale=en`, {
          headers: { 'x-test-unauthenticated': '1' },
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await fetch(`${url}?locale=en&customerUserId=detail-owner`, {
          headers: { 'x-test-actor': 'unrelated-customer' },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await fetch(`${base}/account/bookings/${randomUUID()}?locale=en`, {
          headers: { 'x-test-actor': 'detail-owner' },
        })
      ).status,
    ).toBe(404);

    const response = await fetch(`${url}?locale=en`, {
      headers: { 'x-test-actor': 'detail-owner' },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      id,
      code,
      tourTitle: 'Mountain day trip',
      departureId,
      canReview: false,
      departureDate: '2030-01-12',
      endDate: '2030-01-12',
      status: 'pending',
      holdExpiresAt: '2029-12-02T03:00:00.000Z',
      canRequestCancellation: false,
      canRequestDepartureChange: false,
      name: body.name,
      email: body.email,
      adultCount: 2,
      childCount: 1,
      infantCount: 1,
      adultPriceVnd: 7_900_000,
      childPriceVnd: 0,
      infantPriceVnd: 0,
      discountVnd: 0,
      surchargeVnd: 0,
      totalVnd: 15_800_000,
      paidVnd: 0,
      remainingVnd: 15_800_000,
      paymentStatus: 'unpaid',
      refundStatus: 'not_refunded',
      refundedVnd: 0,
      refunds: [],
      canEditDetails: true,
      canEditPassengers: true,
      passengers: [
        { id: expect.any(String), name: 'Nguyễn Minh', ageGroup: 'adult' },
      ],
      itinerary,
      meeting: null,
      payments: [],
      history: [{ action: 'created', createdAt: initialTime.toISOString() }],
    });

    const reloaded = await fetch(`${url}?locale=vi`, {
      headers: { 'x-test-actor': 'detail-owner' },
    });

    const detail = await reloaded.json();
    expect(detail).toMatchObject({ id, code, tourTitle: 'Tour leo núi' });
    expect(detail).toHaveProperty('meeting', null);
    expect(detail).not.toHaveProperty('meetingPoint');
  });

  it('shows the amount collected for a deposit, a settled booking and a free tour', async () => {
    const { postgres, departure, create, body } = fixture;
    const departureId = await departure();
    const customerUserId = 'customer-payments';
    const ordered = await create({
      ...body,
      departureId,
      customerUserId,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
    });

    expect(ordered.status).toBe(201);
    const { id } = (await ordered.json()) as Booking;
    const confirmed = await fetch(`${base}/bookings/${id}/confirm?locale=en`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: 'Internal confirmation note' }),
    });

    expect(confirmed.status).toBe(201);

    async function recordPayment(
      type: 'deposit' | 'supplement',
      amount: number,
      collectedOn: string,
      voided = false,
    ) {
      const collectionId = randomUUID();

      await postgres.query(
        `INSERT INTO booking_collections
         (id, booking_id, amount, payment_type, created_by, created_at, idempotency_key, fingerprint)
         VALUES ($1, $2, $3, $4, 'staff', $5, $6, 'private-payment-fingerprint')`,
        [collectionId, id, amount, type, collectedOn, randomUUID()],
      );
      await postgres.query(
        `INSERT INTO booking_receipts (collection_id, payment_id, transaction_id, status_version, voided)
         VALUES ($1, $2, $3, 1, $4)`,
        [collectionId, randomUUID(), randomUUID(), voided],
      );
    }

    async function readDetail(bookingId: string) {
      const response = await fetch(
        `${base}/account/bookings/${bookingId}?locale=en`,
        {
          headers: { 'x-test-actor': customerUserId },
        },
      );
      expect(response.status).toBe(200);

      return response.json() as Promise<CustomerBookingDetail>;
    }

    await recordPayment('deposit', 2_370_000, '2029-12-01T03:02:00Z');
    await recordPayment('supplement', 1_000_000, '2029-12-01T03:03:00Z', true);
    const partial = await readDetail(id);

    expect(partial).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'partial',
      paidVnd: 2_370_000,
      remainingVnd: 5_530_000,
    });
    expect(partial.payments).toEqual([
      { paymentType: 'deposit', amountVnd: 2_370_000 },
    ]);
    expect(partial.history).toEqual([
      { action: 'created', createdAt: initialTime.toISOString() },
      { action: 'confirmed', createdAt: initialTime.toISOString() },
    ]);
    expect(partial).not.toHaveProperty('confirmationNote');
    expect(partial).not.toHaveProperty('holdExpiresAt');

    await recordPayment('supplement', 5_530_000, '2029-12-01T03:04:00Z');
    const paid = await readDetail(id);

    expect(paid).toMatchObject({
      paymentStatus: 'paid',
      paidVnd: 7_900_000,
      remainingVnd: 0,
    });
    expect(paid.payments).toEqual([
      { paymentType: 'deposit', amountVnd: 2_370_000 },
      { paymentType: 'supplement', amountVnd: 5_530_000 },
    ]);

    const freeDepartureId = await departure();
    await postgres.query('UPDATE departures SET price_vnd = 0 WHERE id = $1', [
      freeDepartureId,
    ]);
    const free = await create({
      ...body,
      departureId: freeDepartureId,
      customerUserId,
    });

    expect(free.status).toBe(201);
    const freeBooking = (await free.json()) as Booking;
    expect(await readDetail(freeBooking.id)).toMatchObject({
      totalVnd: 0,
      paidVnd: 0,
      remainingVnd: 0,
      paymentStatus: 'not_required',
      payments: [],
    });
  });

  it('returns only bookings linked to the signed-in account regardless of shared contact details', async () => {
    const contact = { ...fixture.body, phoneNumber: '0901234567' };
    const linked = await fixture.create({
      ...contact,
      customerUserId: 'customer-a',
    });
    const other = await fixture.create({
      ...contact,
      customerUserId: 'customer-b',
    });
    const unlinked = await fixture.create(contact);

    expect(linked.status).toBe(201);
    expect(other.status).toBe(201);
    expect(unlinked.status).toBe(201);

    const linkedBooking = (await linked.json()) as Booking;
    const otherBooking = (await other.json()) as Booking;
    const url = `${base}/account/bookings?locale=en&customerUserId=customer-b`;
    const response = await fetch(url, {
      headers: { 'x-test-actor': 'customer-a' },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      items: [
        {
          id: linkedBooking.id,
          code: linkedBooking.code,
          tourTitle: 'mountain-tour',
          departureId: linkedBooking.departureId,
          canReview: false,
          departureDate: '2030-01-12',
          guestCount: 4,
          totalVnd: 21_700_000,
          status: 'pending',
          image: null,
        },
      ],
    });

    const second = await fetch(url, {
      headers: { 'x-test-actor': 'customer-b' },
    });

    expect(await second.json()).toMatchObject({
      items: [{ id: otherBooking.id }],
    });
    expect(
      (await fetch(url, { headers: { 'x-test-unauthenticated': '1' } })).status,
    ).toBe(401);
  });

  it('uses the Vietnam departure date and published duration without changing confirmation status', async () => {
    const { postgres, departure, create, body } = fixture;
    const tourId = randomUUID();
    const page = {
      title: 'Mountain day trip',
      durationDays: 1,
      coverImage: { asset: '/tour.jpg' },
    };

    await postgres.query('INSERT INTO tours (id, slug) VALUES ($1, $2)', [
      tourId,
      'mountain-day-trip',
    ]);
    await postgres.query(
      `INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1, 'en', 1, $2, $3, now())`,
      [tourId, { ...page, title: 'Unpublished title', durationDays: 3 }, page],
    );

    const departureId = await departure(10, '2030-01-12', 0, 0, 'open', tourId);
    const input = { ...body, departureId, customerUserId: 'customer-trip' };
    const ordered = await create(input);
    const held = await create(input);
    expect(ordered.status).toBe(201);
    expect(held.status).toBe(201);

    const { id } = (await ordered.json()) as Booking;
    const { id: heldId } = (await held.json()) as Booking;
    const confirmed = await fetch(`${base}/bookings/${id}/confirm?locale=en`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: 'Agreed by phone' }),
    });
    expect(confirmed.status).toBe(201);

    async function items() {
      const response = await fetch(`${base}/account/bookings?locale=en`, {
        headers: { 'x-test-actor': 'customer-trip' },
      });
      expect(response.status).toBe(200);

      return ((await response.json()) as CustomerBookingsList).items;
    }

    now = new Date('2030-01-11T16:59:59.999Z');
    expect(await items()).toMatchObject([
      { id: heldId, status: 'cancelled' },
      {
        id,
        status: 'confirmed',
        tripPhase: 'upcoming',
        tourTitle: page.title,
        image: page.coverImage,
      },
    ]);

    now = new Date('2030-01-11T17:00:00.000Z');
    expect(await items()).toMatchObject([
      { status: 'cancelled' },
      { status: 'confirmed', tripPhase: 'in_progress' },
    ]);

    now = new Date('2030-01-12T17:00:00.000Z');
    expect(await items()).toMatchObject([
      { status: 'cancelled' },
      { status: 'confirmed', tripPhase: 'completed' },
    ]);

    await postgres.query(
      "UPDATE tour_locales SET published_page = published_page - 'durationDays' WHERE tour_id = $1",
      [tourId],
    );
    const [, missingDuration] = await items();
    expect(missingDuration.status).toBe('confirmed');
    expect(missingDuration.tripPhase).toBeUndefined();

    await postgres.query(
      'UPDATE tour_locales SET published_page=$2 WHERE tour_id=$1',
      [tourId, page],
    );

    for (const [status, tripPhase] of [
      ['preparing', 'upcoming'],
      ['gathering', 'gathering'],
      ['departed', 'in_progress'],
      ['completed', 'completed'],
    ]) {
      await postgres.query(
        "UPDATE departures SET status='closed', operation_revision=operation_revision+1, operation_status=$2 WHERE id=$1",
        [departureId, status],
      );
      expect((await items())[1]).toMatchObject({ id, tripPhase });
      const detail = await fetch(`${base}/account/bookings/${id}?locale=en`, {
        headers: { 'x-test-actor': 'customer-trip' },
      });
      expect(await detail.json()).toMatchObject({ id, tripPhase });
    }
  });
});
