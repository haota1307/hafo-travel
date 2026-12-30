import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { BookingSagaConfiguration } from '@booking/config/saga.configuration';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { createBookingDelivery } from '@bff/test/fixtures/booking-audit.fixture';
import type {
  Booking,
  SagaDetail,
  SagaListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';
import { SagasController } from '@bff/booking/controllers/sagas.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

describePostgres('Saga dashboard over HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  let base: string;
  let now = new Date('2029-12-01T03:00:00.000Z');
  let offline = true;
  let paymentCode: string | undefined;
  const access = ['UI:dashboard/payments', 'payment.read', 'payment.sync'];

  beforeAll(async () => {
    await fixture.initialize();
    base = await fixture.start({
      now: () => now,
      permissions: (request) =>
        request.get('x-business')
          ? ['UI:dashboard/bookings', 'booking.get_all']
          : request.get('x-deny')
            ? ['UI:dashboard/sagas']
            : request.get('x-reader')
              ? ['UI:dashboard/sagas', 'saga.read']
              : [
                  'UI:dashboard/sagas',
                  'saga.read',
                  'UI:dashboard/bookings',
                  'booking.get_all',
                  'UI:dashboard/refunds',
                  'refund.read',
                  'UI:dashboard/departure-operations',
                  'departure_operation.get_all',
                  'departure_operation.get_detail',
                  'booking.create',
                  'booking.confirm',
                  ...(request.get('x-resolver') ? [] : ['saga.retry']),
                  ...(request.get('x-retry') ? [] : ['saga.resolve']),
                  ...(request.get('x-no-business') ? [] : access),
                ],
      rpc: {
        providers: [
          {
            provide: BookingSagaConfiguration,
            useValue: { ...new BookingSagaConfiguration(), syncAttempts: 1 },
          },
          {
            provide: BookingPaymentService,
            useValue: {
              async issueCheckout() {
                throw new Error('Response lost');
              },

              async verifyCheckout() {
                return paymentCode;
              },

              async syncDepartureChange() {
                if (offline) {
                  throw new Error('Disconnected');
                }
              },
            },
          },
        ],
      },
      http: { controllers: [SagasController] },
    });
    await fixture.stopSagaWorker();
  }, 20000);

  afterAll(fixture.close, 20000);

  async function list(query = '') {
    const response = await fetch(`${base}/sagas?${query}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');

    return response.json() as Promise<SagaListResponse>;
  }

  it('allows only readers and filters real booking runs without exposing the checkout input', async () => {
    expect(
      (await fetch(`${base}/sagas`, { headers: { 'x-deny': '1' } })).status,
    ).toBe(403);

    for (const query of [
      'limit=101',
      'page=0',
      'statuses=unknown',
      'names=invalid',
      'from=not-a-date',
      'from=2029-12-02&to=2029-12-01',
    ]) {
      expect((await fetch(`${base}/sagas?${query}`)).status).toBe(400);
    }

    const first = (await (await fixture.create()).json()) as Booking;

    await fixture.runAnotherSagaWorker();
    await fixture.runAnotherSagaWorker();
    now = new Date('2029-12-02T03:00:00.000Z');
    const second = (await (await fixture.create()).json()) as Booking;

    await fixture.runAnotherSagaWorker();
    await fixture.runAnotherSagaWorker();

    const query = `names=BookingCheckoutSaga&statuses=waiting&search=${first.departureCode}&limit=1`;
    const result = await list(query);

    expect(result.total).toBe(2);
    expect(result.statistics).toEqual({
      processing: 0,
      waiting: 2,
      intervention: 0,
      completed: 0,
    });
    expect(result.items).toEqual([
      {
        id: expect.any(String),
        name: 'BookingCheckoutSaga',
        references: [second.code, second.departureCode],
        status: 'waiting',
        step: 'awaitConfirmation',
        attempts: 1,
        updatedAt: now.toISOString(),
      },
    ]);
    expect((await list(query + '&page=2')).items[0].references).toContain(
      first.code,
    );
    expect(
      (await list(query + '&from=2029-12-02T00:00:00Z&to=2029-12-02T04:00:00Z'))
        .total,
    ).toBe(1);
    expect((await list('search=' + first.code)).total).toBe(1);
    expect((await list('search=' + result.items[0].id)).total).toBe(1);
    expect(await list('search=missing')).toMatchObject({ items: [], total: 0 });
  });

  it('returns only dashboard fields and requires booking access for the order link', async () => {
    const booking = (await (await fixture.create()).json()) as Booking;

    await fixture.runAnotherSagaWorker();
    await fixture.runAnotherSagaWorker();

    const { id } = (await list('search=' + booking.code)).items[0];
    const url = base + '/sagas/' + id;

    expect((await fetch(url, { headers: { 'x-deny': '1' } })).status).toBe(403);
    expect((await fetch(base + '/sagas/invalid')).status).toBe(400);
    expect(
      (await fetch(base + '/sagas/2ce02aef-f64e-4cf9-b50b-9f572054e599'))
        .status,
    ).toBe(404);

    const reader = await fetch(url, { headers: { 'x-reader': '1' } });
    expect(reader.status).toBe(200);
    expect(reader.headers.get('cache-control')).toBe('no-store');

    const data = (await reader.json()) as SagaDetail;
    expect(data).toMatchObject({
      id,
      name: 'BookingCheckoutSaga',
      startedAt: now.toISOString(),
      references: [booking.code, booking.departureCode],
      status: 'waiting',
      steps: [
        {
          name: 'createPayment',
          status: 'skipped',
          service: 'Payment',
          attempts: 0,
        },
        {
          name: 'awaitConfirmation',
          status: 'waiting',
          service: 'Booking',
          attempts: 1,
          history: [{ status: 'running' }, { status: 'waiting' }],
        },
        { name: 'closePayments', status: 'pending', attempts: 0 },
      ],
    });
    expect(JSON.stringify(data)).not.toContain(booking.id);
    expect(JSON.stringify(data)).not.toMatch(
      /input|result|fingerprint|token|processId|email|phone|proof/i,
    );
    expect(await (await fetch(url)).json()).toEqual({
      ...data,
      bookingId: booking.id,
    });
  });

  it('cleans up only completed Booking runs after the configured period', async () => {
    const booking = (await (await fixture.create()).json()) as Booking;
    const pending = (await (await fixture.create()).json()) as Booking;
    const confirmation = await fetch(
      `${base}/bookings/${booking.id}/confirm?locale=en`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      },
    );

    expect(confirmation.status).toBe(201);
    expect((await list('search=' + booking.code)).statistics?.completed).toBe(
      1,
    );
    now = new Date(
      now.getTime() +
        Number(process.env['BOOKING_SAGA_RETENTION_DAYS'] ?? 90) * 86400000 -
        1,
    );

    expect(await fixture.cleanupSagas()).toBe(0);
    now = new Date(now.getTime() + 1);

    expect(await fixture.cleanupSagas()).toBe(1);
    expect((await list('search=' + booking.code)).items).toEqual([]);
    expect((await list('search=' + pending.code)).total).toBe(1);
  });

  async function interruptedSync(bookingId = randomUUID()) {
    const { service, definitions } = fixture.sagas;
    const definition = definitions.find(
      ({ name }) => name === 'BookingDepartureChangeSaga',
    );

    if (!definition) {
      throw new Error('Missing departure change definition');
    }

    offline = true;
    const id = await service.start(definition, {
      bookingId,
      collectionIds: [randomUUID()],
    });

    await fixture.runAnotherSagaWorker();
    offline = false;

    return id;
  }

  it('shows only current business progress and protects the run link and history', async () => {
    const bookingId = randomUUID();
    const id = await interruptedSync(bookingId);
    const url = base + '/sagas/status/bookings/' + bookingId;
    const headers = { 'x-business': '1' };

    expect((await fetch(url, { headers: { 'x-reader': '1' } })).status).toBe(
      403,
    );
    expect((await fetch(base + '/sagas/' + id, { headers })).status).toBe(403);
    expect(await (await fetch(url, { headers })).json()).toEqual({
      items: [{ operation: 'departureChange', status: 'review' }],
    });
    expect(await (await fetch(url)).json()).toEqual({
      items: [{ operation: 'departureChange', status: 'review', runId: id }],
    });

    const detail = (await (
      await fetch(base + '/sagas/' + id)
    ).json()) as SagaDetail;
    await intervene(id, {
      revision: detail.revision,
      step: 'syncBookingLimits',
      direction: 'execute',
      action: 'retry',
      reason: 'Connection restored',
    });
    expect(await (await fetch(url)).json()).toEqual({
      items: [{ operation: 'departureChange', status: 'syncing', runId: id }],
    });
    await fixture.runAnotherSagaWorker();
    expect(await (await fetch(url)).json()).toEqual({ items: [] });
  });

  function intervene(
    id: string,
    body: object,
    headers: Record<string, string> = {},
  ) {
    return fetch(base + '/sagas/' + id + '/interventions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  it('authorizes one retry of the stopped sync and audits the session actor', async () => {
    const id = await interruptedSync();
    const detail = async () =>
      (await fetch(base + '/sagas/' + id)).json() as Promise<SagaDetail>;
    const { revision } = await detail();
    const body = {
      revision,
      step: 'syncBookingLimits',
      direction: 'execute',
      action: 'retry',
      reason: 'Payment restored',
      actor: 'forged',
    };

    for (const key of ['x-reader', 'x-resolver', 'x-no-business']) {
      expect((await intervene(id, body, { [key]: '1' })).status).toBe(403);
    }

    expect((await intervene(id, { ...body, reason: ' ' })).status).toBe(400);
    expect(
      (await intervene(id, { ...body, step: 'closePayments' })).status,
    ).toBe(409);
    expect(
      (await intervene(id, { ...body, direction: 'compensate' })).status,
    ).toBe(409);
    expect(
      (await intervene(id, { ...body, action: 'confirm' }, { 'x-retry': '1' }))
        .status,
    ).toBe(403);

    const responses = await Promise.all(
      ['alice', 'bob'].map((actor) =>
        intervene(id, body, { 'x-test-actor': actor, 'x-retry': '1' }),
      ),
    );

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    const actor = responses[0].ok ? 'alice' : 'bob';
    expect((await intervene(id, body)).status).toBe(409);
    await fixture.runAnotherSagaWorker();
    expect(await detail()).toMatchObject({
      status: 'succeeded',
      steps: [{ attempts: 2 }],
      interventions: [
        {
          actor,
          step: body.step,
          direction: 'execute',
          reason: body.reason,
          action: 'retry',
          outcome: 'scheduled',
          at: now.toISOString(),
        },
      ],
    });

    const mongo = process.env['OUTBOX_TEST_MONGODB_URL'];

    if (mongo) {
      const history = new AuditHistoryFixture(mongo);
      const delivery = await createBookingDelivery(fixture.postgres);

      try {
        await history.start();
        await delivery.init();
        await waitForKafka(
          async () => (await history.events(id)).length > 0,
          30000,
        );
        expect(await history.events(id)).toMatchObject([
          {
            action: 'saga.retry',
            target: { id },
            actor: { userId: actor },
            occurredAt: now.toISOString(),
            changes: {
              details: {
                fields: [
                  { name: 'step', after: body.step },
                  { name: 'direction', after: body.direction },
                  { name: 'reason', after: body.reason },
                  { name: 'outcome', after: 'scheduled' },
                ],
              },
            },
          },
        ]);
      } finally {
        await delivery.close();
        await history.close();
      }
    }
  }, 60000);

  async function interruptedPayment() {
    const { service, definitions } = fixture.sagas;
    const checkout = definitions.find(
      ({ name }) => name === 'BookingCheckoutSaga',
    );

    if (!checkout) {
      throw new Error('Missing checkout definition');
    }

    paymentCode = undefined;
    const id = await service.start(checkout, {
      bookingId: randomUUID(),
      paymentChoice: 'full',
      holdExpiresAt: new Date(now.getTime() + 1800000).toISOString(),
    });

    await fixture.runAnotherSagaWorker();

    return id;
  }

  it('continues only after the same resolver verifies an unchanged Payment result', async () => {
    const id = await interruptedPayment();
    const detail = async () =>
      (await fetch(base + '/sagas/' + id)).json() as Promise<SagaDetail>;
    const run = await detail();
    const body = {
      revision: run.revision,
      step: 'createPayment',
      direction: 'execute',
      action: 'verify',
      reason: 'Check with Payment',
    };

    expect(run.target).toEqual({
      step: body.step,
      action: 'verify',
      direction: 'execute',
    });
    expect((await intervene(id, body, { 'x-retry': '1' })).status).toBe(403);
    expect((await intervene(id, body, { 'x-no-business': '1' })).status).toBe(
      403,
    );
    expect((await intervene(id, { ...body, action: 'retry' })).status).toBe(
      409,
    );
    expect(
      (
        await intervene(id, {
          ...body,
          action: 'confirm',
          outcome: 'succeeded',
        })
      ).status,
    ).toBe(409);
    expect(await (await intervene(id, body)).json()).toMatchObject({
      outcome: 'unknown',
    });
    const unknown = await detail();
    expect(unknown.target).not.toHaveProperty('outcome');

    paymentCode = 'PAY-A';
    const verified = await intervene(
      id,
      { ...body, revision: unknown.revision },
      { 'x-resolver': '1' },
    );
    expect(await verified.json()).toMatchObject({ outcome: 'succeeded' });
    const current = await detail();
    const confirm = {
      ...body,
      revision: current.revision,
      action: 'confirm',
      result: 'forged',
    };
    expect(
      (await intervene(id, confirm, { 'x-test-actor': 'other' })).status,
    ).toBe(409);
    paymentCode = 'PAY-B';
    expect((await intervene(id, confirm)).status).toBe(409);
    paymentCode = 'PAY-A';
    expect((await intervene(id, confirm, { 'x-resolver': '1' })).status).toBe(
      201,
    );
    await fixture.runAnotherSagaWorker();
    expect(await detail()).toMatchObject({
      status: 'waiting',
      references: ['PAY-A'],
      steps: [
        { status: 'succeeded', attempts: 1 },
        { status: 'waiting' },
        { status: 'pending' },
      ],
      interventions: [
        { action: 'verify', outcome: 'unknown' },
        { action: 'verify', outcome: 'succeeded' },
        { action: 'confirm', outcome: 'succeeded' },
      ],
    });
  });

  const browser = process.env['PLAYWRIGHT_MODULE'] ? it : it.skip;
  browser(
    'filters live Booking runs in the browser',
    async () => {
      now = new Date('2029-12-03T03:00:00Z');
      const departureId = await fixture.departure(50);
      const bookings: Booking[] = [];

      for (let index = 0; index < 11; index++) {
        bookings.push(
          (await (
            await fixture.create({ ...fixture.body, departureId })
          ).json()) as Booking,
        );
        now = new Date(now.getTime() + 1000);
      }

      await fixture.runAnotherSagaWorker();
      await fixture.runAnotherSagaWorker();

      const sync = await interruptedSync();
      const checkout = await interruptedPayment();
      paymentCode = 'PAY-BROWSER';

      try {
        await promisify(execFile)(
          process.execPath,
          ['--test', 'test/sagas-browser.test.mjs'],
          {
            cwd: resolve(process.cwd(), '../client'),
            env: {
              ...process.env,
              SAGA_BROWSER_BFF: base,
              SAGA_BROWSER_DEPARTURE: bookings[0].departureCode,
              SAGA_BROWSER_SYNC: sync,
              SAGA_BROWSER_CHECKOUT: checkout,
            },
          },
        );
      } catch (error) {
        const failure = error as Error & { stdout?: string; stderr?: string };

        throw new Error(
          `${failure.message}\n${failure.stdout}\n${failure.stderr}`,
          { cause: error },
        );
      }
    },
    240000,
  );

  it('isolates business progress by payment, refund and cancelled departure', async () => {
    const { service, definitions, cancellation, cancellationBooking, refund } =
      fixture.sagas;
    const settlement = definitions.find(
      ({ name }) => name === 'BookingPaymentSettlementSaga',
    );

    if (!settlement) {
      throw new Error('Missing settlement definition');
    }

    const bookingId = randomUUID();
    const paymentId = randomUUID();
    const departureId = randomUUID();
    const refundId = randomUUID();
    const paymentRun = await service.start(settlement, {
      event: { referenceId: bookingId, paymentId },
    });
    const refundRun = await service.start(refund, { bookingId, refundId });
    const parent = await fixture.postgres.transaction((transaction) =>
      service.startGroup(
        cancellation,
        { departureId, bookingCount: 1 },
        {
          transaction,
          idempotency: { subject: 'staff', key: departureId },
          groupKey: departureId,
          childDefinition: cancellationBooking,
          children: [
            {
              key: bookingId,
              input: { departureId, bookingId, processId: randomUUID() },
              references: ['DT-100', 'D-200'],
            },
          ],
        },
      ),
    );
    const [child] = await service.children(parent);

    for (const [scope, id, items] of [
      [
        'payments',
        paymentId,
        [{ operation: 'transfer', runId: paymentRun, status: 'syncing' }],
      ],
      [
        'refunds',
        refundId,
        [{ operation: 'refund', runId: refundRun, status: 'syncing' }],
      ],
      [
        'departures',
        departureId,
        [
          { operation: 'cancellation', runId: parent, status: 'syncing' },
          {
            operation: 'cancelBooking',
            reference: 'DT-100',
            runId: child.id,
            status: 'syncing',
          },
        ],
      ],
    ] as const) {
      const path = base + '/sagas/status/' + scope + '/';

      expect(
        (await fetch(path + id, { headers: { 'x-business': '1' } })).status,
      ).toBe(403);
      expect(await (await fetch(path + bookingId)).json()).toEqual({
        items: [],
      });
      expect(await (await fetch(path + id)).json()).toEqual({ items });
    }
  });
});
