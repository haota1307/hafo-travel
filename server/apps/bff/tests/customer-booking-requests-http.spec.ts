import assert from 'node:assert/strict';

import type {
  Booking,
  BookingListResponse,
  CustomerBookingDetail,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres('customer cancellation requests over BFF HTTP', () => {
  const fixture = bookingFixture();
  const owner = 'customer-owner';
  let base: string;
  let now: Date;

  beforeAll(async () => {
    await fixture.initialize();
    base = await fixture.start({
      now: () => now,
      runExpiryWorker: true,
      http: { controllers: [CustomerBookingsController] },
      permissions: (request) =>
        request.get('x-test-actor')
          ? []
          : [
              'UI:dashboard/bookings',
              'booking.get_all',
              'booking.create',
              'booking.confirm',
              ...(request.get('x-test-read-only') ? [] : ['booking.cancel']),
            ],
    });
  }, 20_000);

  beforeEach(() => {
    now = new Date('2029-12-01T03:00:00.000Z');
  });

  afterAll(fixture.close, 20_000);

  async function createConfirmed() {
    const departureId = await fixture.departure(4);
    const response = await fixture.create({
      ...fixture.body,
      departureId,
      customerUserId: owner,
    });
    expect(response.status).toBe(201);
    const booking = (await response.json()) as Booking;

    expect((await post(`/bookings/${booking.id}/confirm`, {})).status).toBe(
      201,
    );

    return booking;
  }

  function post(path: string, body: unknown, headers = {}) {
    return fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  async function detail(id: string) {
    const response = await fetch(`${base}/account/bookings/${id}`, {
      headers: { 'x-test-actor': owner },
    });
    expect(response.status).toBe(200);

    return response.json() as Promise<CustomerBookingDetail>;
  }

  function submit(id: string, actor = owner) {
    return post(
      `/account/bookings/${id}/cancellation-request`,
      { reason: 'customer_requested' },
      { 'x-test-actor': actor },
    );
  }

  function withdraw(id: string, requestId: string, actor = owner) {
    return post(
      `/account/bookings/${id}/requests/${requestId}/withdraw`,
      {},
      { 'x-test-actor': actor },
    );
  }

  function resolve(
    id: string,
    requestId: string,
    decision: string,
    headers = {},
  ) {
    return post(
      `/bookings/${id}/cancellation-requests/${requestId}/resolve`,
      { decision, reason: 'Reviewed customer request' },
      headers,
    );
  }

  it('locks customer edits while a request is pending and reopens them after rejection', async () => {
    const { id } = await createConfirmed();
    expect((await submit(id, 'other-account')).status).toBe(404);
    expect((await submit(id)).status).toBe(201);
    expect((await submit(id)).status).toBe(409);
    const pending = await detail(id);
    expect(pending).toMatchObject({
      status: 'confirmed',
      canEditDetails: false,
      customerRequest: { type: 'cancellation', status: 'pending' },
    });
    assert(pending.customerRequest);
    const requestId = pending.customerRequest.id;

    const update = (section: string, body: unknown) =>
      fetch(`${base}/account/bookings/${id}/${section}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-test-actor': owner },
        body: JSON.stringify(body),
      });

    expect(
      (
        await update('contact', {
          name: 'Updated guest',
          email: 'updated@example.com',
          phoneNumber: '0901234567',
        })
      ).status,
    ).toBe(409);
    expect((await update('passengers', { passengers: [] })).status).toBe(409);
    expect((await withdraw(id, requestId, 'other-account')).status).toBe(404);

    const filtered = await fetch(`${base}/bookings?customerRequest=pending`);
    expect(filtered.status).toBe(200);
    const list = (await filtered.json()) as BookingListResponse;
    expect(list).toMatchObject({ pendingCustomerRequestCount: 1 });
    expect(list.items.map((item) => item.id)).toEqual([id]);

    expect(
      (await resolve(id, requestId, 'rejected', { 'x-test-read-only': '1' }))
        .status,
    ).toBe(403);
    expect((await resolve(id, requestId, 'rejected')).status).toBe(201);
    expect(await detail(id)).toMatchObject({
      status: 'confirmed',
      canEditDetails: true,
      customerRequest: {
        status: 'rejected',
        resolutionReason: 'Reviewed customer request',
      },
    });
    expect((await submit(id)).status).toBe(201);
    const retry = await detail(id);
    assert(retry.customerRequest);
    expect(retry.customerRequest.id).not.toBe(requestId);
    expect((await withdraw(id, retry.customerRequest.id)).status).toBe(201);
  });

  it('allows either withdrawal or approval to win, releasing seats only for approval', async () => {
    const { id, departureId } = await createConfirmed();
    expect((await submit(id)).status).toBe(201);
    const { customerRequest } = await detail(id);
    assert(customerRequest);
    const requestId = customerRequest.id;

    const [withdrawal, approval] = await Promise.all([
      withdraw(id, requestId),
      resolve(id, requestId, 'approved'),
    ]);
    expect([withdrawal.status, approval.status].sort()).toEqual([201, 409]);
    const approved = approval.status === 201;
    const result = await detail(id);
    expect(result).toMatchObject({
      status: approved ? 'cancelled' : 'confirmed',
      customerRequest: { status: approved ? 'approved' : 'withdrawn' },
    });
    const staff = await fetch(`${base}/bookings/${id}`);
    expect(await staff.json()).toMatchObject({ status: result.status });
    const replacement = await fixture.create({
      ...fixture.body,
      customerUserId: 'new-owner',
      departureId,
    });
    expect(replacement.status).toBe(approved ? 201 : 409);
  });

  it('expires at midnight in Vietnam and leaves the confirmed booking intact', async () => {
    const { id } = await createConfirmed();
    now = new Date('2030-01-11T16:59:59.999Z');
    expect((await submit(id)).status).toBe(201);
    const { customerRequest } = await detail(id);
    assert(customerRequest);
    const requestId = customerRequest.id;

    now = new Date('2030-01-11T17:00:00.000Z');
    expect((await resolve(id, requestId, 'approved')).status).toBe(409);
    expect(await detail(id)).toMatchObject({
      status: 'confirmed',
      canEditDetails: false,
      customerRequest: { status: 'expired' },
    });
    expect((await withdraw(id, requestId)).status).toBe(409);
    expect((await submit(id)).status).toBe(409);
  });
});
