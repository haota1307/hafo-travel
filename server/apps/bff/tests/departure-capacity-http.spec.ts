import { randomUUID } from 'node:crypto';

import { DepartureEntity } from '@common/entities/departure.entity';
import { TourEntity } from '@common/entities/tour.entity';
import type {
  Booking,
  Departure,
  BookingListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';

describePostgres('departure capacity over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture({ entities: [TourEntity, DepartureEntity] });
  const { postgres, tourId, body, create, departure } = fixture;
  let base: string;
  let now = new Date('2029-12-01T03:00:00.000Z');

  beforeAll(async () => {
    await fixture.initialize();

    base = await fixture.start({
      now: () => now,
      permissions: (request) => [
        'UI:dashboard/departures',
        'departure.get_all',
        ...(request.get('x-test-read-only')
          ? []
          : ['departure.update', 'departure.delete']),
        ...(request.get('x-test-no-ui') ? [] : ['UI:dashboard/bookings']),
        ...(request.get('x-test-no-read') ? [] : ['booking.get_all']),
        ...(request.get('x-test-read-only') ? [] : ['booking.create']),
        ...(request.get('x-test-no-confirm') ? [] : ['booking.confirm']),
      ],
      rpc: {
        controllers: [DepartureController],
        providers: [DepartureService, DepartureRepository],
      },
      http: { controllers: [DeparturesController] },
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  async function read<TResult = BookingListResponse>(path = '') {
    const response = await fetch(`${base}/bookings${path}`);

    expect(response.status).toBe(200);

    return response.json() as Promise<TResult>;
  }

  function change(
    path: string,
    input: unknown,
    method = 'PATCH',
    headers: Record<string, string> = {},
  ) {
    return fetch(`${base}/departures${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(input),
    });
  }

  async function getTrip(id: string) {
    const response = await fetch(`${base}/departures/${id}?locale=en`);

    expect(response.status).toBe(200);

    return response.json() as Promise<Departure>;
  }

  it('reports confirmed and held seats and rejects unsafe schedule changes atomically', async () => {
    const trip = await departure();
    const confirmed = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;

    expect(
      (
        await fetch(`${base}/bookings/${confirmed.id}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await create({
          ...body,
          departureId: trip,
          adultCount: 3,
          childCount: 0,
          infantCount: 0,
        })
      ).status,
    ).toBe(201);
    expect(await getTrip(trip)).toMatchObject({
      confirmedSeats: 4,
      heldSeats: 3,
      remainingSeats: 3,
      capacity: 10,
    });

    const values = {
      tourId,
      departureDate: '2030-01-12',
      capacity: 7,
      priceVnd: 8000000,
      status: 'open',
    };

    expect((await change(`/${trip}`, values)).status).toBe(200);
    expect((await change(`/${trip}`, { ...values, capacity: 6 })).status).toBe(
      409,
    );
    expect(
      (await change(`/${trip}`, { ...values, departureDate: '2030-01-13' }))
        .status,
    ).toBe(409);

    const otherTour = randomUUID();

    await postgres.query('INSERT INTO tours (id, slug) VALUES ($1, $2)', [
      otherTour,
      'other-tour',
    ]);
    expect(
      (await change(`/${trip}`, { ...values, tourId: otherTour })).status,
    ).toBe(409);

    const empty = await departure();

    expect(
      (await change('/bulk-delete', { ids: [empty, trip] }, 'POST')).status,
    ).toBe(409);
    expect(await getTrip(empty)).toMatchObject({ id: empty });
    expect(await getTrip(trip)).toMatchObject({
      capacity: 7,
      remainingSeats: 0,
      status: 'open',
      priceVnd: 8000000,
    });

    const listed = (await (
      await fetch(`${base}/departures?locale=vi&limit=100`)
    ).json()) as { items: Departure[] };

    expect(listed.items.find((item) => item.id === trip)).toMatchObject({
      remainingSeats: 0,
      confirmedSeats: 4,
      heldSeats: 3,
    });
  });

  it('keeps full departures open, releases expired holds and confirms existing bookings after closure', async () => {
    const trip = await departure();
    const confirmed = (await (
      await create({
        ...body,
        departureId: trip,
        adultCount: 8,
        childCount: 0,
        infantCount: 0,
      })
    ).json()) as Booking;
    const holding = (await (
      await create({
        ...body,
        departureId: trip,
        adultCount: 2,
        childCount: 0,
        infantCount: 0,
      })
    ).json()) as Booking;

    expect(await getTrip(trip)).toMatchObject({
      remainingSeats: 0,
      status: 'open',
    });
    expect(
      (await change('/bulk-status', { ids: [trip], status: 'closed' })).status,
    ).toBe(200);
    expect(
      (
        await create({
          ...body,
          departureId: trip,
          adultCount: 1,
          childCount: 0,
          infantCount: 0,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await fetch(`${base}/bookings/${confirmed.id}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
    ).toBe(201);
    expect(await getTrip(trip)).toMatchObject({
      confirmedSeats: 8,
      heldSeats: 2,
      remainingSeats: 0,
      status: 'closed',
    });

    now = new Date(holding.holdExpiresAt);

    expect(
      (await change('/bulk-status', { ids: [trip], status: 'open' })).status,
    ).toBe(200);
    expect(await getTrip(trip)).toMatchObject({
      confirmedSeats: 8,
      heldSeats: 0,
      remainingSeats: 2,
      status: 'open',
    });

    const values = {
      tourId,
      departureDate: '2030-01-12',
      capacity: 12,
      priceVnd: 9000000,
      status: 'open',
    };

    expect((await change(`/${trip}`, values)).status).toBe(200);
    expect(await read<Booking>(`/${confirmed.id}`)).toMatchObject({
      adultPriceVnd: 7900000,
      status: 'confirmed',
    });
    expect(await getTrip(trip)).toMatchObject({
      capacity: 12,
      priceVnd: 9000000,
      remainingSeats: 4,
    });
  });

  it('uses current departure permissions for individual and bulk changes', async () => {
    const trip = await departure();
    const headers = { 'x-test-read-only': 'true' };
    const values = {
      tourId,
      departureDate: '2030-01-12',
      capacity: 8,
      priceVnd: 9000000,
      status: 'closed',
    };

    expect((await change(`/${trip}`, values, 'PATCH', headers)).status).toBe(
      403,
    );
    expect(
      (
        await change(
          '/bulk-status',
          { ids: [trip], status: 'closed' },
          'PATCH',
          headers,
        )
      ).status,
    ).toBe(403);
    expect(
      (await change('/bulk-delete', { ids: [trip] }, 'POST', headers)).status,
    ).toBe(403);
    expect(await getTrip(trip)).toMatchObject({
      capacity: 10,
      status: 'open',
      priceVnd: 7900000,
    });
  });

  it('serializes capacity reductions against new bookings without exceeding capacity', async () => {
    const trip = await departure(4);
    const values = {
      tourId,
      departureDate: '2030-01-12',
      capacity: 3,
      priceVnd: 7900000,
      status: 'open',
    };
    const responses = await Promise.all([
      create({ ...body, departureId: trip }),
      change(`/${trip}`, values),
    ]);

    expect(responses.filter((response) => response.ok)).toHaveLength(1);
    expect(responses.find((response) => !response.ok)?.status).toBe(409);

    const saved = await getTrip(trip);

    expect(saved.capacity >= saved.heldSeats + saved.confirmedSeats).toBe(true);
    expect([0, 3]).toContain(saved.remainingSeats);
  });
});
