import { randomUUID } from 'node:crypto';

import { of } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type {
  Booking,
  BookingHistoryList,
  BookingListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { BookingCustomersController } from '@bff/booking/controllers/booking-customers.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres('booking contacts over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  const { departureId, body, create, departure } = fixture;
  let base: string;
  let now = new Date('2029-12-01T03:00:00.000Z');

  beforeAll(async () => {
    await fixture.initialize();

    base = await fixture.start({
      now: () => now,
      permissions: (request) => [
        ...(request.get('x-test-no-ui') ? [] : ['UI:dashboard/bookings']),
        ...(request.get('x-test-no-read') ? [] : ['booking.get_all']),
        ...(request.get('x-test-read-only') ? [] : ['booking.create']),
        ...(request.get('x-test-no-confirm') ? [] : ['booking.confirm']),
        ...(request.get('x-test-no-update') ? [] : ['booking.update']),
        ...(request.get('x-test-no-adjust') ? [] : ['booking.adjust_price']),
        ...(request.get('x-test-no-customer-read') ? [] : ['customer.get_all']),
      ],
      runExpiryWorker: true,
      http: {
        controllers: [BookingCustomersController],
        providers: [
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: {
              getService: () => ({
                listCustomers: () =>
                  of({
                    customers: [
                      {
                        userId: 'customer-123',
                        fullName: 'Account name',
                        email: 'account@example.com',
                        phoneNumber: '0909999999',
                        status: 'active',
                        createdAt: '',
                        supportStaffId: 'private-staff',
                      },
                    ],
                  }),
              }),
            },
          },
        ],
      },
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  async function read<TResult = BookingListResponse>(path = '') {
    const response = await fetch(`${base}/bookings${path}`);

    expect(response.status).toBe(200);

    return response.json() as Promise<TResult>;
  }

  it('returns booking contact options from customer accounts with booking-create permission', async () => {
    expect(await read('/customers?search=Account')).toEqual({
      items: [
        {
          userId: 'customer-123',
          name: 'Account name',
          email: 'account@example.com',
          phoneNumber: '0909999999',
        },
      ],
    });
    const denied = await fetch(`${base}/bookings/customers`, {
      headers: { 'x-test-read-only': '1' },
    });
    expect(denied.status).toBe(403);
    expect(
      (
        await fetch(`${base}/bookings/customers`, {
          headers: { 'x-test-no-customer-read': '1' },
        })
      ).status,
    ).toBe(403);
  });

  it('warns about matching active contacts without creating and allows an explicit new booking with replay', async () => {
    const key = randomUUID();
    const first = await create(
      { ...body, phoneNumber: '0901234567' },
      { 'Idempotency-Key': key },
    );
    expect(first.status).toBe(201);
    const saved = (await first.json()) as Booking;
    const duplicates = await read<{ items: Booking[] }>(
      `/duplicates?departureId=${departureId}&email=AN%40example.com`,
    );
    expect(duplicates.items.map((item) => item.code)).toEqual([saved.code]);
    expect((await read()).total).toBe(1);
    expect(
      await read(
        `/duplicates?departureId=${departureId}&phoneNumber=0901234567`,
      ),
    ).toMatchObject({ items: [{ id: saved.id, code: saved.code }] });
    const otherTrip = await departure();
    expect(
      await read(`/duplicates?departureId=${otherTrip}&phoneNumber=0901234567`),
    ).toMatchObject({ items: [] });
    const secondKey = randomUUID();
    const second = await create({ ...body }, { 'Idempotency-Key': secondKey });
    expect(second.status).toBe(201);
    const additional = (await second.json()) as Booking;
    expect(additional.code).not.toBe(saved.code);
    expect(
      await (
        await create({ ...body }, { 'Idempotency-Key': secondKey })
      ).json(),
    ).toMatchObject({ id: additional.id });
    expect((await read()).total).toBe(2);
    expect((await create({ ...body, adultCount: 20 })).status).toBe(409);
    expect((await read()).total).toBe(2);
  });
  it('updates only the booking contact with history and enforces permission and departure-day cutoff', async () => {
    const trip = await departure();
    const created = await create({
      ...body,
      departureId: trip,
      customerUserId: 'customer-123',
    });
    const saved = (await created.json()) as Booking;
    const input = {
      name: 'Updated contact',
      phoneNumber: '0907777777',
      note: 'Private booking note',
    };
    const update = (headers = {}) =>
      fetch(`${base}/bookings/${saved.id}/contact?locale=en`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(input),
      });
    expect((await update({ 'x-test-no-update': '1' })).status).toBe(403);
    expect((await read<Booking>(`/${saved.id}`)).name).toBe(body.name);
    expect((await update()).status).toBe(201);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      ...input,
      customerUserId: 'customer-123',
    });
    expect(await read('/customers')).toMatchObject({
      items: [
        {
          name: 'Account name',
          email: 'account@example.com',
          phoneNumber: '0909999999',
        },
      ],
    });

    const history = await read<BookingHistoryList>(`/${saved.id}/history`);
    const changed = history.items.find(
      (item) => item.action === 'contact_updated',
    );
    expect(changed).toBeDefined();

    expect(JSON.parse(changed?.beforeJson ?? '{}')).toMatchObject({
      name: body.name,
      email: body.email,
    });
    expect(JSON.parse(changed?.afterJson ?? '{}')).toMatchObject(input);
    await fetch(`${base}/bookings/${saved.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    now = new Date('2030-01-12T16:59:59Z');
    expect((await update()).status).toBe(201);
    now = new Date('2030-01-12T17:00:00Z');
    expect((await update()).status).toBe(409);
    now = new Date('2029-12-01T03:00:00Z');
  });

  it('ignores expired bookings when checking duplicates and rejects contact edits', async () => {
    const trip = await departure();
    const created = await create({ ...body, departureId: trip });
    const saved = (await created.json()) as Booking;
    now = new Date(saved.holdExpiresAt);
    expect(
      await read(`/duplicates?departureId=${trip}&email=an%40example.com`),
    ).toMatchObject({ items: [] });
    const response = await fetch(`${base}/bookings/${saved.id}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Other',
        email: 'other@example.com',
        note: '',
      }),
    });
    expect(response.status).toBe(409);
    expect((await read<Booking>(`/${saved.id}`)).status).toBe('cancelled');
    expect(
      await read(`/duplicates?departureId=${trip}&email=an%40example.com`),
    ).toMatchObject({ items: [] });
    now = new Date('2029-12-01T03:00:00Z');
  });
});
