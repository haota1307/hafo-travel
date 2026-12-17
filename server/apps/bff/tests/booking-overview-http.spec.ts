import { DepartureEntity } from '@common/entities/departure.entity';
import { TourEntity } from '@common/entities/tour.entity';
import type {
  Booking,
  BookingOccupancy,
  BookingOverview,
} from '@common/interfaces/grpc/booking/v1/booking';

import { BookingOverviewController } from '@bff/booking/controllers/booking-overview.controller';
import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';
import { BookingOverviewController as BookingOverviewGrpcController } from '@booking/reservation/controllers/booking-overview.controller';
import { BookingOverviewRepository } from '@booking/reservation/repositories/booking-overview.repository';
import { BookingOverviewService } from '@booking/reservation/services/booking-overview.service';

describePostgres('booking overview over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture({ entities: [TourEntity, DepartureEntity] });
  const { postgres, tourId, body, create, departure } = fixture;
  let base: string;
  let now = new Date('2029-12-01T03:00:00.000Z');

  beforeAll(async () => {
    await fixture.initialize();
    await postgres.query(
      `INSERT INTO tour_locales (tour_id, locale, version, draft_page) VALUES
       ($1, 'vi', 1, '{"title":"Hành trình núi"}'), ($1, 'en', 1, '{"title":"Mountain itinerary"}')`,
      [tourId],
    );

    base = await fixture.start({
      now: () => now,
      permissions: (request) => [
        ...(request.get('x-test-no-ui') ? [] : ['UI:dashboard/bookings']),
        ...(request.get('x-test-no-read') ? [] : ['booking.get_all']),
        ...(request.get('x-test-no-departure-ui')
          ? []
          : ['UI:dashboard/departures']),
        ...(request.get('x-test-no-departure-read')
          ? []
          : ['departure.get_all']),
        ...(request.get('x-test-read-only') ? [] : ['booking.create']),
        ...(request.get('x-test-no-confirm') ? [] : ['booking.confirm']),
      ],
      rpc: {
        controllers: [BookingOverviewGrpcController, DepartureController],
        providers: [
          BookingOverviewRepository,
          BookingOverviewService,
          DepartureService,
          DepartureRepository,
        ],
      },
      http: { controllers: [BookingOverviewController, DeparturesController] },
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  it('returns booking counts and confirmed guests for both Vietnam periods, including past trips', async () => {
    const trip = await departure(20, '2029-12-02');
    const saved = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;
    await fetch(`${base}/bookings/${saved.id}/confirm?locale=vi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const cancelled = (await (
      await create({ ...body, departureId: await departure() })
    ).json()) as Booking;
    await postgres.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1",
      [cancelled.id],
    );
    now = new Date('2030-01-01T03:00:00Z');
    const current = (await (
      await create({ ...body, departureId: await departure() })
    ).json()) as Booking;
    await fetch(`${base}/bookings/${current.id}/confirm?locale=en`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    await create({ ...body, departureId: await departure() });

    const query = 'locale=en&from=2029-11-30T17:00:00Z&to=2030-01-02T17:00:00Z';
    const response = await fetch(`${base}/booking-overview?${query}`);
    expect(response.status).toBe(200);
    const result = (await response.json()) as BookingOverview;
    expect(result.orders).toHaveLength(4);
    expect(
      result.orders.filter((order) => order.status === 'confirmed'),
    ).toHaveLength(2);
    expect(
      result.orders.filter((order) => order.status === 'cancelled'),
    ).toHaveLength(1);
    expect(
      result.orders.filter((order) => order.status === 'pending'),
    ).toHaveLength(1);
    expect(
      result.orders
        .filter((order) => order.status === 'confirmed')
        .map((order) => order.guestCount),
    ).toEqual([4, 4]);
    expect(result.tours).toEqual([
      { id: tourId, title: 'Mountain itinerary', image: '' },
    ]);

    for (const locale of ['vi', 'en']) {
      const previousResponse = await fetch(
        `${base}/booking-overview?locale=${locale}&from=2029-11-30T17:00:00Z&to=2029-12-31T17:00:00Z`,
      );
      const previous = (await previousResponse.json()) as BookingOverview;
      const currentResponse = await fetch(
        `${base}/booking-overview?locale=${locale}&from=2029-12-31T17:00:00Z&to=2030-01-02T17:00:00Z`,
      );
      const currentPeriod = (await currentResponse.json()) as BookingOverview;

      expect(previousResponse.status).toBe(200);
      expect(currentResponse.status).toBe(200);
      expect(previous.orders.map(({ status }) => status)).toEqual([
        'confirmed',
        'cancelled',
      ]);
      expect(currentPeriod.orders.map(({ status }) => status)).toEqual([
        'confirmed',
        'pending',
      ]);
      expect(previous.tours[0].title).toBe(
        locale === 'vi' ? 'Hành trình núi' : 'Mountain itinerary',
      );
      expect(
        currentPeriod.orders.find(({ status }) => status === 'confirmed')
          ?.guestCount,
      ).toBe(4);
    }

    for (const denied of ['x-test-no-ui', 'x-test-no-read']) {
      const forbidden = await fetch(`${base}/booking-overview?${query}`, {
        headers: { [denied]: '1' },
      });
      expect(forbidden.status).toBe(403);
    }

    const empty = await fetch(
      `${base}/booking-overview?locale=vi&from=2028-01-01T17:00:00Z&to=2028-01-02T17:00:00Z`,
    );
    expect(await empty.json()).toEqual({ orders: [], tours: [] });
    const invalid = await fetch(
      `${base}/booking-overview?locale=vi&from=2030-01-01T17:00:00Z&to=2029-01-02T17:00:00Z`,
    );
    expect(invalid.status).toBe(400);
  });

  it('includes capacity without bookings and uses Vietnam midnight boundaries', async () => {
    await departure(30, '2031-01-31');
    const trip = await departure(10, '2031-02-01');
    await departure(50, '2031-02-02');

    const response = await fetch(
      `${base}/booking-overview/occupancy?locale=vi&from=2031-01-31T17:00:00Z&to=2031-02-01T17:00:00Z`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      departures: [
        {
          id: trip,
          departureDate: '2031-02-01',
          capacity: 10,
          confirmedSeats: 0,
        },
      ],
    });
  });

  it('returns confirmed occupancy by departure date, independently of booking creation and active holds', async () => {
    now = new Date('2030-01-10T03:00:00Z');
    const currentTrip = await departure(10, '2030-03-05');
    const fullTrip = await departure(20, '2030-03-06');
    const previousTrip = await departure(20, '2030-02-05');
    const outsideTrip = await departure(50, '2030-03-11');

    for (const [trip, count] of [
      [currentTrip, 4],
      [fullTrip, 20],
      [previousTrip, 5],
    ]) {
      const created = await create({
        ...body,
        departureId: trip,
        adultCount: count,
        childCount: 0,
        infantCount: 0,
      });
      expect(created.status).toBe(201);
      const saved = (await created.json()) as Booking;
      const confirmed = await fetch(
        `${base}/bookings/${saved.id}/confirm?locale=vi`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        },
      );
      expect(confirmed.status).toBe(201);
    }

    await postgres.query(
      "UPDATE departures SET status = 'closed' WHERE id = $1",
      [fullTrip],
    );
    now = new Date('2030-03-01T03:00:00Z');
    const cancelled = (await (
      await create({
        ...body,
        departureId: currentTrip,
        adultCount: 2,
        childCount: 0,
        infantCount: 0,
      })
    ).json()) as Booking;
    await postgres.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1",
      [cancelled.id],
    );
    expect(
      (
        await create({
          ...body,
          departureId: currentTrip,
          adultCount: 3,
          childCount: 0,
          infantCount: 0,
        })
      ).status,
    ).toBe(201);

    for (const locale of ['vi', 'en']) {
      const response = await fetch(
        `${base}/booking-overview/occupancy?locale=${locale}&from=2030-01-31T17:00:00Z&to=2030-03-10T17:00:00Z`,
      );
      expect(response.status).toBe(200);
      const result = (await response.json()) as BookingOccupancy;
      expect(result.departures).toEqual([
        {
          id: previousTrip,
          departureDate: '2030-02-05',
          capacity: 20,
          confirmedSeats: 5,
        },
        {
          id: currentTrip,
          departureDate: '2030-03-05',
          capacity: 10,
          confirmedSeats: 4,
        },
        {
          id: fullTrip,
          departureDate: '2030-03-06',
          capacity: 20,
          confirmedSeats: 20,
        },
      ]);
      expect(JSON.stringify(result)).not.toContain(outsideTrip);
      const remaining = await fetch(
        `${base}/departures/${currentTrip}?locale=${locale}`,
      );
      expect(remaining.status).toBe(200);
      expect(await remaining.json()).toMatchObject({
        confirmedSeats: 4,
        heldSeats: 3,
        remainingSeats: 3,
        capacity: 10,
      });

      const empty = await fetch(
        `${base}/booking-overview/occupancy?locale=${locale}&from=2028-01-01T17:00:00Z&to=2028-01-02T17:00:00Z`,
      );
      expect(empty.status).toBe(200);
      expect(await empty.json()).toEqual({ departures: [] });
    }

    for (const denied of [
      'x-test-no-ui',
      'x-test-no-read',
      'x-test-no-departure-ui',
      'x-test-no-departure-read',
    ]) {
      const forbidden = await fetch(
        `${base}/booking-overview/occupancy?locale=en&from=2030-01-31T17:00:00Z&to=2030-03-10T17:00:00Z`,
        { headers: { [denied]: '1' } },
      );
      expect(forbidden.status).toBe(403);
      expect(await forbidden.text()).not.toContain('confirmedSeats');
    }

    const invalid = await fetch(
      `${base}/booking-overview/occupancy?locale=vi&from=2030-03-10T17:00:00Z&to=2030-01-31T17:00:00Z`,
    );
    expect(invalid.status).toBe(400);
  });
});
