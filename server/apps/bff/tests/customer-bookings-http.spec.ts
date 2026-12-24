import { randomUUID } from 'node:crypto';

import type {
  Booking,
  CustomerBookingDetail,
  CustomerBookingsList,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres('customer bookings over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  const initialTime = new Date('2029-12-01T03:00:00.000Z');
  let now = initialTime;
  let base: string;

  beforeAll(async () => {
    await fixture.initialize();

    base = await fixture.start({
      now: () => now,
      http: { controllers: [CustomerBookingsController] },
      permissions: (request) =>
        request.get('x-test-actor')
          ? []
          : ['UI:dashboard/bookings', 'booking.create', 'booking.confirm'],
    });
  }, 20_000);

  beforeEach(() => {
    now = initialTime;
  });

  afterAll(fixture.close, 20_000);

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
