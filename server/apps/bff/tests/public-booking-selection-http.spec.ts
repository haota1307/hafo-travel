import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { TourEntity } from '@common/entities/tour.entity';
import { TourLocaleEntity } from '@common/entities/tour-locale.entity';
import type { PublicTourDetail } from '@common/interfaces/grpc/booking/v1/booking';

import { PublicToursController } from '@bff/booking/controllers/public-tours.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';

describePostgres('public booking selection over BFF HTTP', () => {
  const fixture = bookingFixture({ entities: [TourEntity, TourLocaleEntity] });
  let base: string;
  let now = new Date('2030-01-10T03:00:00.000Z');

  beforeAll(async () => {
    await fixture.initialize();
    await fixture.postgres.query(
      `INSERT INTO tour_locales (
        tour_id, locale, version, draft_page, published_page, published_at
      ) VALUES ($1, 'vi', 1, $2, $2, now())`,
      [fixture.tourId, { title: 'Mountain tour' }],
    );

    base = await fixture.start({
      now: () => now,
      permissions: (request) =>
        request.get('x-test-booking-staff')
          ? ['UI:dashboard/bookings', 'booking.create', 'booking.confirm']
          : [],
      rpc: {
        controllers: [CatalogController],
        providers: [
          CatalogService,
          CatalogRepository,
          TourMediaService,
          {
            provide: GRPC_SERVICES.MEDIA_SERVICE,
            useValue: { getService: () => ({}) },
          },
        ],
      },
      http: { controllers: [PublicToursController] },
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  async function publishedDepartures() {
    const response = await fetch(
      `${base}/public/tours/mountain-tour?locale=vi`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');

    return ((await response.json()) as PublicTourDetail).departures;
  }

  it('shows current prices and remaining seats without taking a place', async () => {
    const departureId = await fixture.departure(4, '2030-01-12', 5900000, 0);
    const staff = { 'x-test-booking-staff': '1' };
    const booking = { ...fixture.body, departureId };
    const confirmed = await fixture.create(booking, staff);
    expect(confirmed.status).toBe(201);

    const { id } = (await confirmed.json()) as { id: string };
    const confirmation = await fetch(`${base}/bookings/${id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...staff },
      body: '{}',
    });
    expect(confirmation.status).toBe(201);
    await confirmation.arrayBuffer();

    expect(await publishedDepartures()).toContainEqual({
      id: departureId,
      code: expect.any(String),
      departureDate: '2030-01-12',
      priceVnd: 7900000,
      childPriceVnd: 5900000,
      infantPriceVnd: 0,
      remainingSeats: 0,
    });

    const pending = await fixture.create(fixture.body, staff);
    expect(pending.status).toBe(201);
    await pending.arrayBuffer();

    expect(await publishedDepartures()).toContainEqual(
      expect.objectContaining({ id: fixture.departureId, remainingSeats: 12 }),
    );

    now = new Date('2030-01-11T03:00:01.000Z');

    for (const departures of [
      await publishedDepartures(),
      await publishedDepartures(),
    ]) {
      expect(departures).toContainEqual(
        expect.objectContaining({
          id: fixture.departureId,
          remainingSeats: 16,
        }),
      );
    }
  });
});
