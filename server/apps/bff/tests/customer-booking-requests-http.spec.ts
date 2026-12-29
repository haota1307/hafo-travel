import assert from 'node:assert/strict';
import { of } from 'rxjs';
import { notificationFixture } from '@bff/test/fixtures/notification.fixture';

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
  const view = ['UI:dashboard/bookings', 'booking.get_all'];
  const inbox = process.env['NOTIFICATION_TEST_KAFKA_BROKERS']
    ? notificationFixture({
        getService: () => ({
          listStaffPermissions: () =>
            of({
              items: [
                {
                  userId: 'booking-staff',
                  permissions: [...view, 'booking.confirm'],
                },
                {
                  userId: 'handler',
                  permissions: [...view, 'booking.confirm', 'booking.cancel'],
                },
                { userId: 'viewer', permissions: view },
              ],
            }),
        }),
      })
    : undefined;
  const owner = 'customer-owner';
  let base: string;
  let now: Date;

  beforeAll(async () => {
    await fixture.initialize();
    const notifications = await inbox?.initialize();
    await inbox?.serve();
    await inbox?.publishFrom(fixture.postgres);
    base = await fixture.start({
      now: () => now,
      runExpiryWorker: true,
      http: {
        ...notifications,
        controllers: [
          ...(notifications?.controllers ?? []),
          CustomerBookingsController,
        ],
      },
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

  afterAll(async () => {
    await inbox?.close();
    await fixture.close();
  }, 20_000);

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

  if (inbox) {
    it('routes each request to eligible staff and delivers a single decision to the owner', async () => {
      const { id } = await createConfirmed();
      await inbox.waitForCount(base, 'handler', 1);
      expect((await inbox.list(base, 'booking-staff')).items).toHaveLength(0);
      expect((await submit(id)).status).toBe(201);
      const requestId = (await detail(id)).customerRequest?.id;
      assert(requestId);
      const open = await inbox.waitForCount(base, 'handler', 2);
      expect(open.items).toContainEqual(
        expect.objectContaining({
          type: 'BOOKING_CANCELLATION_REQUESTED',
          target: { kind: 'BOOKING_CANCELLATION', id },
          data: expect.objectContaining({ requestId }),
        }),
      );
      expect((await inbox.list(base, 'viewer')).items).toHaveLength(0);
      expect((await resolve(id, requestId, 'rejected')).status).toBe(201);
      const closed = await inbox.waitForCount(base, 'handler', 1);
      expect(
        closed.items.find((item) => item.data.requestId === requestId)?.data
          .workStatus,
      ).toBe('PROCESSED');
      expect(
        (await inbox.waitForCount(base, owner, 3)).items.map(
          (item) => item.type,
        ),
      ).toContain('BOOKING_CANCELLATION_REJECTED');
      expect((await submit(id)).status).toBe(201);
      const next = (await detail(id)).customerRequest?.id;
      assert(next);
      const staff = await fetch(base + '/bookings/' + id);
      expect(((await staff.json()) as Booking).requestHistory?.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: requestId, status: 'rejected' }),
          expect.objectContaining({ id: next, status: 'pending' }),
        ]),
      );
      expect(
        (await inbox.waitForCount(base, 'handler', 2)).items.some(
          (item) => item.data.requestId === next,
        ),
      ).toBe(true);
      expect((await resolve(id, next, 'approved')).status).toBe(201);
      const final = await inbox.waitForCount(base, owner, 4);
      expect(
        final.items.filter((item) => item.type === 'BOOKING_CANCELLED'),
      ).toHaveLength(1);
      expect((await inbox.waitForCount(base, 'handler', 1)).items).toHaveLength(
        3,
      );
    }, 45000);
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
