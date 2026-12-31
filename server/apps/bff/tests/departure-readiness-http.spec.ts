import { DepartureTaskRemindersService } from '@booking/departure-operations/services/departure-task-reminders.service';
import { notificationFixture } from '@bff/test/fixtures/notification.fixture';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { randomUUID } from 'node:crypto';
import { of } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { requestGrpcData } from '@common/utils/rpc.util';
import {
  DEPARTURE_READINESS_SERVICE_NAME,
  type DepartureReadinessServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import { DepartureEntity } from '@common/entities/departure.entity';
import { TourEntity } from '@common/entities/tour.entity';
import type {
  Booking,
  CancellationImpact,
  CancellationCases,
  DepartureReadiness,
  DepartureManifestResponse,
  DepartureOperationHistoryResponse,
  SagaDetail,
  SagaListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import { SagasController } from '@bff/booking/controllers/sagas.controller';
import { DepartureReadinessController } from '@bff/booking/controllers/departure-readiness.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';
import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureReadinessRpcController } from '@booking/departure-operations/controllers/departure-readiness.controller';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

describePostgres('departure readiness over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture({ entities: [DepartureEntity, TourEntity] });
  const first = '123456781234567812345678';
  const second = '223456781234567812345678';
  const inbox = process.env['NOTIFICATION_TEST_KAFKA_BROKERS']
    ? notificationFixture({
        getService: () => ({
          listStaffPermissions: () =>
            of({
              items: [first, second].map((userId) => ({
                userId,
                permissions: [
                  'UI:dashboard/departure-operations',
                  'departure_operation.get_all',
                  'departure_operation.get_detail',
                  'departure_operation.update',
                ],
              })),
            }),
        }),
      })
    : undefined;
  let base: string;
  let now: Date;

  beforeAll(async () => {
    await fixture.initialize();
    const notifications = await inbox?.initialize();
    await inbox?.serve();
    await inbox?.publishFrom(fixture.postgres);
    base = await fixture.start({
      now: () => now,
      rpc: {
        controllers: [
          DepartureController,
          DepartureOperationsRpcController,
          DepartureReadinessRpcController,
        ],
        providers: [
          ...(inbox ? [DepartureTaskRemindersService] : []),
          DepartureRepository,
          DepartureService,
          DepartureOperationsRepository,
          DepartureOperatorRepository,
          DepartureOperationsService,
        ],
      },
      http: {
        controllers: [
          ...(notifications?.controllers ?? []),
          SagasController,
          DeparturesController,
          DepartureOperationsController,
          DepartureReadinessController,
          CustomerBookingsController,
        ],
        providers: [
          ...(notifications?.providers ?? []),
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: {
              getService: () => ({
                listDepartureOperators: () =>
                  of({
                    items: [
                      { userId: '123456781234567812345678', name: 'Lan' },
                      { userId: second, name: 'Binh' },
                    ],
                  }),
              }),
            },
          },
        ],
      },
      permissions: (request) =>
        request.get('x-test-actor') &&
        request.get('x-test-actor') !== '123456781234567812345678'
          ? []
          : [
              'UI:dashboard/sagas',
              'saga.read',
              'UI:dashboard/departure-operations',
              'departure_operation.get_all',
              'departure_operation.get_detail',
              ...(request.get('x-test-view-only')
                ? []
                : [
                    'departure_operation.confirm',
                    'departure_operation.update',
                  ]),
              ...(request.get('x-test-no-reopen')
                ? []
                : ['departure_operation.reopen']),
              ...(request.get('x-test-operations-only')
                ? []
                : [
                    'UI:dashboard/payments',
                    'payment.read',
                    ...(request.get('x-test-no-finance')
                      ? []
                      : ['payment.reconcile', 'UI:dashboard/transactions']),
                    'departure_operation.attendance',
                    'UI:dashboard/bookings',
                    'booking.get_all',
                    'booking.create',
                    'booking.get_detail',
                    'booking.update',
                    'UI:dashboard/departures',
                    'departure.get_all',
                    'departure.update',
                    'booking.confirm',
                    'booking.cancel',
                    'booking.change_departure',
                    'booking.adjust_price',
                  ]),
            ],
      roleName: (request) => request.get('x-test-role') ?? 'administrator',
    });
  }, 20_000);

  beforeEach(() => {
    now = new Date('2030-01-11T14:00:00.000Z');
  });

  afterAll(async () => {
    await inbox?.close();
    await fixture.close();
  }, 20000);

  if (inbox) {
    it('transfers departure tasks and sends each Vietnam due milestone once after trip completion', async () => {
      const departure = await fixture.departure();
      const path = '/departure-operations/' + departure;
      const notices = async (user: string) =>
        (await inbox.list(base, user, { limit: '100' })).items.filter(
          (item) => item.target?.id === departure,
        );
      expect(
        (await write('PUT', path + '/operator', { operatorId: first })).status,
      ).toBe(204);
      await waitForKafka(
        async () => (await notices(first)).length === 1,
        15000,
      );
      await fixture.postgres.query(
        "UPDATE departures SET operation_status='completed',status='closed' WHERE id=$1",
        [departure],
      );
      expect(
        (
          await post(path + '/tasks/new', {
            kind: 'complaint',
            operatorId: second,
            dueDate: '2030-01-13',
            content: 'Meal quality',
          })
        ).status,
      ).toBe(204);
      await waitForKafka(async () => (await notices(second)).length === 1);
      const assigned = (await notices(second))[0];
      expect(assigned.type).toBe('DEPARTURE_TASK_ASSIGNED');
      const taskId = assigned.data.taskId;
      expect(
        (
          await post(path + '/tasks', {
            taskId,
            revision: 1,
            status: 'processing',
            operatorId: first,
            reason: 'Cover shift',
          })
        ).status,
      ).toBe(204);
      await waitForKafka(
        async () =>
          (await notices(second))[0]?.data.workStatus === 'TRANSFERRED',
      );
      const tasks = async () =>
        (await notices(first)).filter((item) => item.data.taskId === taskId);
      await waitForKafka(async () => (await tasks()).length === 1);

      const clock = { now: () => new Date('2030-01-12T01:00:00.000Z') };
      const worker = new DepartureTaskRemindersService(fixture.postgres, clock);
      const other = new DepartureTaskRemindersService(fixture.postgres, clock);
      await fixture.postgres.query(
        `ALTER TABLE notification_outbox ADD CONSTRAINT reject_reminders
         CHECK (payload->'work'->>'action' <> 'REMIND') NOT VALID`,
      );

      try {
        await expect(worker.remindDue()).rejects.toThrow('reject_reminders');
        expect(
          await fixture.postgres.query(
            'SELECT reminded_stage FROM departure_tasks WHERE id = $1',
            [taskId],
          ),
        ).toEqual([{ reminded_stage: 0 }]);
      } finally {
        await fixture.postgres.query(
          'ALTER TABLE notification_outbox DROP CONSTRAINT reject_reminders',
        );
      }

      await Promise.all([worker.remindDue(), other.remindDue()]);

      for (const [day, type, priority] of [
        ['12', 'DEPARTURE_TASK_UPCOMING', 'ATTENTION'],
        ['13', 'DEPARTURE_TASK_DUE', 'ATTENTION'],
        ['14', 'DEPARTURE_TASK_OVERDUE', 'URGENT'],
      ]) {
        now = new Date('2030-01-' + day + 'T01:00:00.000Z');
        await waitForKafka(
          async () => (await tasks()).some((item) => item.type === type),
          15000,
        );
        expect(
          (await tasks()).filter((item) => item.type === type),
        ).toMatchObject([{ priority }]);
      }

      now = new Date('2030-01-15T01:00:00.000Z');
      expect(
        (
          await post(path + '/tasks', {
            taskId,
            revision: 2,
            status: 'completed',
            result: 'Resolved',
          })
        ).status,
      ).toBe(204);
      await waitForKafka(async () =>
        (await tasks()).every((item) => item.data.workStatus === 'PROCESSED'),
      );
      expect(await tasks()).toHaveLength(4);
      expect(await notices(second)).toHaveLength(1);
    }, 65000);
  }

  function post(path: string, body: unknown, headers = {}) {
    return write('POST', path, body, headers);
  }

  function write(method: string, path: string, body: unknown, headers = {}) {
    return fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  async function startGathering(departureId: string) {
    const path = '/departure-operations/' + departureId;
    const meeting = await fetch(base + path + '/meeting', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: '2030-01-11',
        time: '22:00',
        locationName: 'Central station',
        address: '1 Station Square',
        contactPhone: '+84 901 234 567',
      }),
    });
    expect(meeting.status).toBe(200);
    expect((await post(path + '/start-gathering', {})).status).toBe(204);
  }

  function readiness(
    id: string,
    headers: Record<string, string> = { 'x-test-operations-only': '1' },
  ) {
    return fetch(base + '/departure-operations/' + id + '/readiness', {
      headers,
    });
  }

  async function create(departureId: string, extra = {}) {
    const response = await fixture.create({
      ...fixture.body,
      departureId,
      ...extra,
    });
    expect(response.status).toBe(201);

    return (await response.json()) as Booking;
  }

  it('finishes cancellation per booking while the confirmed customer still has a choice', async () => {
    const id = await fixture.departure();
    const held = await create(id);
    const confirmed = await create(id);
    const path = '/departure-operations/' + id;

    expect(
      (await post('/bookings/' + confirmed.id + '/confirm', {})).status,
    ).toBe(201);

    const { impactRevision } = (await (
      await fetch(base + path + '/cancellation')
    ).json()) as CancellationImpact;
    const body = { impactRevision, reason: 'weather', explanation: 'Storm' };

    await fixture.stopSagaWorker();

    try {
      expect((await post(path + '/cancel', body)).status).toBe(204);
      expect((await post(path + '/cancel', body)).status).toBe(409);

      const cancellation = await fixture.activeCancellation(id);

      const runs = (await (
        await fetch(
          base +
            '/sagas?names=DepartureCancellationSaga&search=' +
            held.departureCode,
        )
      ).json()) as SagaListResponse;
      const parentUrl = base + '/sagas/' + runs.items[0].id;
      const parent = (await (await fetch(parentUrl)).json()) as SagaDetail;

      expect(parent.status).toBe('waiting');
      expect(parent.children).toHaveLength(2);

      for (const booking of [held, confirmed]) {
        const child = parent.children.find(
          (item) => item.bookingId === booking.id,
        );

        expect(child?.references).toEqual([
          booking.code,
          booking.departureCode,
        ]);
        expect(
          await (await fetch(base + '/sagas/' + child?.id)).json(),
        ).toMatchObject({
          parentId: parent.id,
          bookingId: booking.id,
          name: 'DepartureCancellationBookingSaga',
        });
      }

      const restricted = await fetch(parentUrl, {
        headers: { 'x-test-operations-only': '1' },
      });
      expect(restricted.status).toBe(200);
      expect(await restricted.text()).not.toContain('bookingId');

      expect(await cancellation.parent()).toMatchObject({
        name: 'DepartureCancellationSaga',
        status: 'waiting',
        pendingChildren: 2,
      });
      expect(
        (await cancellation.children()).map((child) => child.childKey),
      ).toEqual([held.id, confirmed.id].sort());

      await fixture.runAnotherSagaWorker();
      await fixture.runAnotherSagaWorker();
      await fixture.runAnotherSagaWorker();

      expect(await cancellation.parent()).toMatchObject({
        status: 'succeeded',
        pendingChildren: 0,
      });
      expect(await (await fetch(parentUrl)).json()).toMatchObject({
        status: 'succeeded',
        children: [{ status: 'succeeded' }, { status: 'succeeded' }],
      });
      expect(
        await (
          await fetch(
            base + '/departure-operations/cases/list?departureId=' + id,
          )
        ).json(),
      ).toMatchObject({
        completed: false,
        items: expect.arrayContaining([
          expect.objectContaining({ bookingId: held.id, status: 'resolved' }),
          expect.objectContaining({
            bookingId: confirmed.id,
            status: 'awaiting_contact',
          }),
        ]),
      });
    } finally {
      base = await fixture.restart();
    }
  });

  it('cancels once after checking impact and protects financial data', async () => {
    const id = await fixture.departure();
    const path = '/departure-operations/' + id;
    const preview = () => fetch(base + path + '/cancellation');
    const initial = await preview();

    expect(initial.status).toBe(200);

    const input = {
      impactRevision: ((await initial.json()) as CancellationImpact)
        .impactRevision,
      reason: 'weather',
      explanation: 'Storm',
    };

    const held = await create(id);

    expect(
      (await post(path + '/cancel', input, { 'x-test-view-only': '1' })).status,
    ).toBe(403);
    expect((await post(path + '/cancel', input)).status).toBe(409);

    const impact = (await (await preview()).json()) as CancellationImpact;

    expect(impact).toMatchObject({
      pending: 1,
      confirmed: 0,
      passengers: 4,
      retainedVnd: 0,
    });

    input.impactRevision = impact.impactRevision;

    expect(
      (await post(path + '/cancel', { ...input, explanation: ' ' })).status,
    ).toBe(400);
    expect((await post(path + '/cancel', input)).status).toBe(204);
    expect((await post(path + '/cancel', input)).status).toBe(409);
    expect(
      await (await fetch(base + '/departures/' + id)).json(),
    ).toMatchObject({ operationStatus: 'cancelled', status: 'closed' });

    expect(
      await (await fetch(base + '/bookings/' + held.id)).json(),
    ).toMatchObject({ status: 'cancelled' });
    await fixture.runAnotherSagaWorker();

    const history = (await (
      await fetch(base + path + '/history', {
        headers: { 'x-test-operations-only': '1' },
      })
    ).json()) as DepartureOperationHistoryResponse;

    const cancellations = history.items.filter(
      (item) => item.action === 'departure_cancelled',
    );

    expect(cancellations).toHaveLength(1);
    expect(history.items).toContainEqual(
      expect.objectContaining({
        action: 'notification_pending',
        detailsJson: expect.stringContaining(held.code),
      }),
    );
    expect(JSON.parse(cancellations[0].detailsJson)).toEqual({
      pending: 1,
      confirmed: 0,
      passengers: 4,
      reason: 'weather',
      explanation: 'Storm',
    });
    expect(
      (
        await write('PATCH', '/departures/bulk-status', {
          ids: [id],
          status: 'open',
        })
      ).status,
    ).toBe(409);
    expect((await post(path + '/reopen', { reason: 'Restore' })).status).toBe(
      409,
    );
    expect(
      (await fixture.create({ ...fixture.body, departureId: id })).status,
    ).toBeGreaterThanOrEqual(400);

    const other = await create(await fixture.departure());

    expect(
      (
        await post('/bookings/' + other.id + '/change-departure', {
          departureId: id,
        })
      ).status,
    ).toBe(409);
  });

  it('keeps free, paid and unpaid confirmations, and refreshes impact when a payment arrives', async () => {
    const id = await fixture.departure(16);
    const path = '/departure-operations/' + id;
    const confirmed: Booking[] = [];

    for (let i = 0; i < 3; i++) {
      const booking = await create(id, { phoneNumber: '0901234567' });

      expect(
        (await post('/bookings/' + booking.id + '/confirm', {})).status,
      ).toBe(201);
      confirmed.push(booking);
    }

    await fixture.postgres.query(
      'UPDATE departures SET price_vnd=0 WHERE id=$1',
      [id],
    );
    confirmed.push(await create(id));

    const preview = async () =>
      (await (
        await fetch(base + path + '/cancellation')
      ).json()) as CancellationImpact;
    const cancel = (impact: CancellationImpact) =>
      post(path + '/cancel', {
        impactRevision: impact.impactRevision,
        reason: 'weather',
        explanation: 'Storm',
      });
    const initial = await preview();

    for (const [index, amount] of [3000000, 15800000].entries()) {
      const collectionId = randomUUID();

      await fixture.postgres.query(
        `INSERT INTO booking_collections
          (id, booking_id, amount, payment_type, created_by, created_at, idempotency_key, fingerprint)
          VALUES ($1, $2, $3, $4, 'staff', $5, $6, '')`,
        [
          collectionId,
          confirmed[index].id,
          amount,
          index === 0 ? 'deposit' : 'full',
          now,
          randomUUID(),
        ],
      );
      await fixture.postgres.query(
        `INSERT INTO booking_receipts (collection_id, payment_id, transaction_id, status_version, voided)
          VALUES ($1, $2, $3, 1, false)`,
        [collectionId, randomUUID(), randomUUID()],
      );
    }

    expect((await cancel(initial)).status).toBe(409);
    const current = await preview();

    expect(current).toMatchObject({ confirmed: 4, retainedVnd: 18800000 });
    expect((await cancel(current)).status).toBe(204);
    await fixture.runAnotherSagaWorker();
    await fixture.postgres.query(
      `UPDATE departure_notifications
       SET status='failed', recipient=$3, completed_at=$4
       WHERE departure_id=$1 AND booking_id=$2 AND kind='departure_cancelled'`,
      [id, confirmed[0].id, fixture.body.email, now],
    );

    const list = async (headers = {}) =>
      (
        (await (
          await fetch(
            base + '/departure-operations/cases/list?departureId=' + id,
            { headers },
          )
        ).json()) as CancellationCases
      ).items;
    const allCases = (await (
      await fetch(base + '/departure-operations/cases/list')
    ).json()) as CancellationCases;

    expect(allCases.items).toEqual(expect.arrayContaining(await list()));
    expect(await list()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          bookingId: confirmed[0].id,
          status: 'awaiting_contact',
          retainedVnd: 3000000,
          contactPhone: '0901234567',
          contactEmail: fixture.body.email,
          cancellationEmailFailed: true,
          overdue: false,
          escalation: false,
        }),
      ]),
    );
    expect(
      (await list({ 'x-test-operations-only': '1' }))[0],
    ).not.toHaveProperty('retainedVnd');
    const restricted = await list({ 'x-test-operations-only': '1' });
    const restrictedContact = restricted.find(
      (item) => item.bookingId === confirmed[0].id,
    );
    expect(restrictedContact).toBeDefined();
    expect(restrictedContact).not.toHaveProperty('contactPhone');
    expect(restrictedContact).not.toHaveProperty('contactEmail');
    expect(restrictedContact).not.toHaveProperty('cancellationEmailFailed');
    const cases = confirmed.map((booking) => ({
      bookingId: booking.id,
      departureId: id,
    }));
    const assign = { cases, operatorId: '123456781234567812345678' };
    const root = '/departure-operations/cases/';
    expect(
      (await post(root + 'assign', assign, { 'x-test-view-only': '1' })).status,
    ).toBe(403);
    expect((await post(root + 'assign', assign)).status).toBe(204);
    expect((await list()).map((item) => item.operatorName)).toEqual([
      'Lan',
      'Lan',
      'Lan',
      'Lan',
    ]);
    const contact = {
      ...cases[0],
      note: 'Called',
      appointment: '2030-01-12T10:00:00Z',
    };
    expect((await post(root + 'contact', contact)).status).toBe(204);
    expect(
      (await post(root + 'contact', { ...contact, choice: 'resolved' })).status,
    ).toBe(400);
    expect(await list()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: 'awaiting_response',
          history: [
            expect.objectContaining({ operatorName: 'Lan' }),
            expect.objectContaining({
              note: 'Called',
              appointment: contact.appointment,
            }),
          ],
        }),
      ]),
    );
    now = new Date(now.getTime() + 48 * 3600000);
    expect((await list())[0]).toMatchObject({
      overdue: true,
      escalation: false,
    });
    now = new Date(now.getTime() + 5 * 86400000);
    expect((await list())[0]).toMatchObject({
      overdue: true,
      escalation: true,
    });
    expect(
      (await post(root + 'contact', { ...contact, choice: 'refund_requested' }))
        .status,
    ).toBe(204);
    expect(await list()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: 'refund_requested',
          overdue: false,
          escalation: false,
        }),
      ]),
    );

    for (const [index, booking] of confirmed.entries()) {
      expect(
        await (await fetch(base + '/bookings/' + booking.id)).json(),
      ).toMatchObject({
        code: booking.code,
        status: 'confirmed',
        remainingVnd: 0,
        retainedVnd: [3000000, 15800000, 0, 0][index],
      });
    }
  });

  it('moves a paid booking after cancellation only at the agreed price and tracks each replacement', async () => {
    const source = await fixture.departure();
    const target = await fixture.departure(4, '2031-03-18');
    const cheaper = await fixture.departure(4, '2031-05-18');
    const booking = await create(source);
    const path = '/bookings/' + booking.id;

    expect((await post(path + '/confirm', {})).status).toBe(201);

    const collection = randomUUID();

    await fixture.postgres.query(
      `INSERT INTO booking_collections (id,booking_id,amount,payment_type,created_by,created_at,idempotency_key,fingerprint)
      VALUES ($1,$2,5000000,'deposit','staff',$3,$4,'')`,
      [collection, booking.id, now, randomUUID()],
    );
    await fixture.postgres.query(
      'INSERT INTO booking_receipts (collection_id,payment_id,transaction_id,status_version,voided) VALUES ($1,$2,$3,1,false)',
      [collection, randomUUID(), randomUUID()],
    );
    await fixture.postgres.query(
      'UPDATE departures SET price_vnd=CASE WHEN id=$1 THEN 2750000 ELSE 2150000 END WHERE id IN ($1,$2)',
      [target, cheaper],
    );

    async function cancel(id: string) {
      const url = '/departure-operations/' + id;
      const { impactRevision } = (await (
        await fetch(base + url + '/cancellation')
      ).json()) as CancellationImpact;

      expect(
        (
          await post(url + '/cancel', {
            impactRevision,
            reason: 'weather',
            explanation: 'Storm',
          })
        ).status,
      ).toBe(204);
    }

    const cases = async (id: string) =>
      (
        await fetch(base + '/departure-operations/cases/list?departureId=' + id)
      ).json();

    await cancel(source);
    now = new Date('2030-01-15T09:00:00Z');

    const move = path + '/change-departure';
    const input = {
      sourceDepartureId: source,
      departureId: target,
      expectedTotalVnd: 5200000,
      expectedDepartureDate: '2031-03-18',
      supportDiscountVnd: 300000,
      reason: 'Support',
    };

    expect(
      (await post(move, input, { 'x-test-operations-only': '1' })).status,
    ).toBe(403);
    expect(
      (await post(move, { ...input, expectedTotalVnd: 5100000 })).status,
    ).toBe(409);
    const result = await post(move, input);

    expect(result.status).toBe(201);
    expect(await result.json()).toMatchObject({
      code: booking.code,
      departureId: target,
      remainingVnd: 200000,
      discountVnd: 300000,
    });

    await cancel(target);

    now = new Date('2030-01-17T09:00:00Z');
    const second = await post(move, {
      sourceDepartureId: target,
      departureId: cheaper,
      expectedTotalVnd: 4000000,
      expectedDepartureDate: '2031-05-18',
      reason: 'New trip',
    });

    expect(await second.json()).toMatchObject({
      code: booking.code,
      status: 'confirmed',
      refundableVnd: 1000000,
    });
    expect(await cases(source)).toMatchObject({
      completed: true,
      total: 1,
      resolved: 1,
      pending: 0,
      awaitingRefund: 0,
      overdue: 0,
      items: [
        { status: 'resolved', history: [{ choice: 'departure_changed' }] },
      ],
    });
    expect(await cases(target)).toMatchObject({
      completed: false,
      total: 1,
      resolved: 0,
      pending: 0,
      awaitingRefund: 1,
      overdue: 0,
      items: [
        {
          status: 'awaiting_refund',
          dueAt: '2030-01-22T16:59:59.999Z',
          overdue: false,
        },
      ],
    });
  });

  it('lets only the owner choose again after cancellation and serializes competing choices', async () => {
    const source = await fixture.departure(10);
    const target = await fixture.departure(10, '2030-01-18');
    const owner = { 'x-test-actor': 'customer-owner' };
    const booking = await create(source, {
      customerUserId: 'customer-owner',
      email: 'other@example.com',
    });
    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    const path = '/departure-operations/' + source;
    const notices = async (user: string) =>
      (await inbox?.list(base, user, { limit: '100' }))?.items.filter(
        (item) =>
          item.target?.id === source &&
          item.target?.kind === 'CANCELLATION_CASE',
      ) ?? [];

    if (inbox) {
      expect(
        (await write('PUT', path + '/operator', { operatorId: first })).status,
      ).toBe(204);
    }

    const { impactRevision } = (await (
      await fetch(base + path + '/cancellation')
    ).json()) as CancellationImpact;
    expect(
      (
        await post(path + '/cancel', {
          impactRevision,
          reason: 'weather',
          explanation: 'Storm',
          internalNote: 'secret',
        })
      ).status,
    ).toBe(204);

    if (inbox) {
      const customerNotices = async () =>
        (
          await inbox.list(base, 'customer-owner', { limit: '100' })
        ).items.filter(
          (item) =>
            item.target?.id === booking.id &&
            item.type === 'DEPARTURE_CANCELLED',
        );
      await waitForKafka(
        async () => (await customerNotices()).length === 1,
        15000,
      );
      expect((await customerNotices())[0]).toMatchObject({
        priority: 'URGENT',
        data: {
          bookingCode: booking.code,
          departureId: source,
          outcome: 'awaiting_choice',
        },
      });
      expect(JSON.stringify(await customerNotices())).not.toContain('secret');
      await waitForKafka(
        async () => (await notices(first)).length === 1,
        15000,
      );
      expect(
        (
          await post('/departure-operations/cases/assign', {
            operatorId: second,
            cases: [{ departureId: source, bookingId: booking.id }],
          })
        ).status,
      ).toBe(204);
      await waitForKafka(async () => (await notices(second)).length === 1);
      expect((await notices(first))[0].data.workStatus).toBe('TRANSFERRED');
    }

    now = new Date('2030-01-13T09:00:00Z');
    const account = '/account/bookings/' + booking.id;
    const cancel = (headers: Record<string, string>) =>
      post(
        account + '/cancellation-request',
        { reason: 'customer_requested' },
        headers,
      );

    for (const actor of ['other', 'other@example.com']) {
      const headers = {
        'x-test-actor': actor,
        'x-test-email':
          actor === 'other' ? 'unrelated@example.com' : 'other@example.com',
      };
      expect((await fetch(base + account, { headers })).status).toBe(404);
      expect((await cancel(headers)).status).toBe(404);
    }

    const detail = await (
      await fetch(base + account, { headers: owner })
    ).json();
    expect(detail).toMatchObject({
      departureCancellation: 'Storm',
      canRequestCancellation: true,
      canRequestDepartureChange: true,
    });
    expect(JSON.stringify(detail)).not.toContain('secret');
    const options = await (
      await fetch(base + account + '/departure-change-options', {
        headers: owner,
      })
    ).json();
    expect(options).toMatchObject({
      items: [{ departureId: target, priceDifferenceVnd: 15800000 }],
    });
    expect(
      (
        await post('/departure-operations/cases/contact', {
          departureId: source,
          bookingId: booking.id,
          note: 'Customer asked for a replacement by phone',
          choice: 'change_requested',
        })
      ).status,
    ).toBe(204);

    const results = await Promise.all([cancel(owner), cancel(owner)]);
    expect(results.map((item) => item.status).sort()).toEqual([201, 409]);
    const staff = async () =>
      (await (await fetch(base + '/bookings/' + booking.id)).json()) as Booking;
    const cases = async () =>
      await (
        await fetch(
          base + '/departure-operations/cases/list?departureId=' + source,
        )
      ).json();
    expect(await cases()).toMatchObject({
      items: [{ status: 'refund_requested' }],
    });
    expect(
      (
        await post('/departure-operations/cases/contact', {
          departureId: source,
          bookingId: booking.id,
          note: 'Conflicting',
          choice: 'change_requested',
        })
      ).status,
    ).toBe(409);

    if (inbox) {
      await waitForKafka(async () =>
        (await notices(second)).some(
          (item) => item.type === 'CANCELLATION_REFUND_REQUESTED',
        ),
      );
      expect(await notices(first)).toHaveLength(1);
    }

    const request = (await staff()).customerRequest;
    expect(request).toMatchObject({ status: 'pending', preserved: true });
    expect(
      (
        await post(
          account + '/requests/' + request?.id + '/withdraw',
          {},
          owner,
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await post(
          account + '/departure-change-request',
          {
            departureId: target,
            expectedDepartureDate: '2030-01-18',
            expectedTotalVnd: 15800000,
            expectedPriceDifferenceVnd: 15800000,
          },
          owner,
        )
      ).status,
    ).toBe(201);
    const latest = await staff();
    expect(latest).toMatchObject({
      departureId: source,
      customerRequest: {
        status: 'pending',
        proposedDepartureId: target,
        priceDifferenceVnd: 15800000,
      },
    });
    expect(await cases()).toMatchObject({
      items: [{ status: 'change_requested' }],
    });

    if (inbox) {
      await waitForKafka(async () =>
        (await notices(second)).some(
          (item) => item.type === 'CANCELLATION_CHANGE_REQUESTED',
        ),
      );
    }

    const requestId = latest.customerRequest?.id;
    expect(
      (
        await post(
          '/bookings/' +
            booking.id +
            '/departure-change-requests/' +
            requestId +
            '/resolve',
          { decision: 'approved', reason: 'Accepted' },
        )
      ).status,
    ).toBe(201);
    expect(
      (await post(account + '/requests/' + requestId + '/withdraw', {}, owner))
        .status,
    ).toBe(409);
    expect(await cases()).toMatchObject({ items: [{ status: 'resolved' }] });

    if (inbox) {
      await waitForKafka(async () =>
        (await notices(second)).every(
          (item) => item.data.workStatus === 'PROCESSED' && item.readAt,
        ),
      );
      expect(await notices(second)).toHaveLength(3);
    }
  }, 55000);

  it('resolves requests on cancellation and keeps the outbound choice after the original date', async () => {
    const source = await fixture.departure(16);
    const target = await fixture.departure(10, '2030-01-18');
    const owner = { 'x-test-actor': 'customer-owner' };
    const confirmed = async (id: string) => {
      const booking = await create(id, {
        customerUserId: owner['x-test-actor'],
      });

      expect(
        (await post('/bookings/' + booking.id + '/confirm', {})).status,
      ).toBe(201);

      return booking;
    };
    const first = await confirmed(source);
    const second = await confirmed(source);
    const third = await confirmed(target);
    const detail = async (booking: Booking) =>
      (await (await fetch(base + '/bookings/' + booking.id)).json()) as Booking;
    const path = '/departure-operations/' + source;

    expect(
      (
        await post(
          '/account/bookings/' + first.id + '/cancellation-request',
          { reason: 'customer_requested' },
          owner,
        )
      ).status,
    ).toBe(201);

    for (const booking of [second, third]) {
      expect(
        (
          await post(
            '/account/bookings/' + booking.id + '/departure-change-request',
            {
              departureId: booking === second ? target : source,
              expectedDepartureDate:
                booking === second ? '2030-01-18' : '2030-01-12',
              expectedTotalVnd: 15800000,
              expectedPriceDifferenceVnd: 0,
            },
            owner,
          )
        ).status,
      ).toBe(201);
    }

    const { impactRevision } = (await (
      await fetch(base + path + '/cancellation')
    ).json()) as CancellationImpact;

    expect(
      (
        await post(path + '/cancel', {
          impactRevision,
          reason: 'weather',
          explanation: 'Storm',
        })
      ).status,
    ).toBe(204);
    expect(await detail(first)).toMatchObject({
      status: 'cancelled',
      customerRequest: { status: 'approved' },
    });
    expect(await detail(third)).toMatchObject({
      departureId: target,
      status: 'confirmed',
      customerRequest: { status: 'rejected' },
    });

    if (inbox) {
      const notices = async () =>
        (
          await inbox.list(base, 'customer-owner', { limit: '100' })
        ).items.filter(
          (item) =>
            item.type === 'DEPARTURE_CANCELLED' &&
            item.data.departureId === source,
        );
      await waitForKafka(async () => (await notices()).length === 2, 15000);
      expect((await notices()).map((item) => item.data.outcome).sort()).toEqual(
        ['cancellation_approved', 'change_requested'],
      );
      expect(
        (
          await inbox.list(base, 'customer-owner', { limit: '100' })
        ).items.filter(
          (item) =>
            item.target?.id === first.id && item.type === 'BOOKING_CANCELLED',
        ),
      ).toHaveLength(0);
      const cases = async (user: string) =>
        (await inbox.list(base, user, { limit: '100' })).items.filter(
          (item) =>
            item.target?.id === source &&
            item.target.kind === 'CANCELLATION_CASE',
        );
      const operator = '123456781234567812345678';
      const other = '223456781234567812345678';
      await waitForKafka(async () => (await cases(other)).length === 1);
      expect(
        (
          await post(
            '/departure-operations/cases/assign',
            {
              operatorId: operator,
              cases: [{ departureId: source, bookingId: second.id }],
            },
            { 'x-test-actor': operator },
          )
        ).status,
      ).toBe(204);
      await waitForKafka(
        async () => (await cases(other))[0]?.data.workStatus === 'TRANSFERRED',
      );
      expect(await cases(operator)).toHaveLength(1);
    }

    now = new Date('2030-01-13T09:00:00Z');
    const retained = await detail(second);

    expect(retained).toMatchObject({
      code: second.code,
      status: 'confirmed',
      remainingVnd: 0,
      departureId: source,
      customerRequest: {
        status: 'pending',
        preserved: true,
        proposedDepartureId: target,
      },
    });
    expect(
      (
        await post(
          '/bookings/' +
            second.id +
            '/departure-change-requests/' +
            retained.customerRequest?.id +
            '/resolve',
          { decision: 'approved', reason: 'Accepted' },
        )
      ).status,
    ).toBe(201);
    expect(await detail(second)).toMatchObject({
      code: second.code,
      status: 'confirmed',
      remainingVnd: 15800000,
      departureId: target,
    });
  }, 45000);

  it('serializes cancellation with confirmation even after meeting time', async () => {
    const id = await fixture.departure();
    const booking = await create(id);
    const path = '/departure-operations/' + id;
    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    await startGathering(id);
    now = new Date('2030-01-11T15:10:00Z');

    const reviewed = (await (await readiness(id)).json()) as DepartureReadiness;
    const preview = (await (
      await fetch(base + path + '/cancellation')
    ).json()) as CancellationImpact;

    expect(preview).toMatchObject({ confirmed: 1, pending: 0, passengers: 4 });

    const responses = await Promise.all([
      post(path + '/cancel', {
        impactRevision: preview.impactRevision,
        reason: 'weather',
        explanation: 'Storm',
      }),
      post(path + '/confirm', {
        manifestRevision: reviewed.manifestRevision,
        confirmedAbsentCount: reviewed.unmarkedPassengers,
      }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      204, 409,
    ]);
    expect((await fetch(base + path + '/cancellation')).status).toBe(409);
  });

  it('rejects oversized handover proofs over gRPC before saving a task', async () => {
    const id = await fixture.departure();
    await fixture.postgres.query(
      "UPDATE departures SET operation_status = 'completed', status = 'closed' WHERE id = $1",
      [id],
    );
    const client = fixture.client.getService<DepartureReadinessServiceClient>(
      DEPARTURE_READINESS_SERVICE_NAME,
    );
    const pdf = Buffer.alloc(2 * 1024 * 1024 + 1);
    pdf.write('%PDF-1.4');
    pdf.write('%%EOF', pdf.length - 5);

    await expect(
      requestGrpcData(client.addDepartureTask, {
        id,
        actorUserId: first,
        task: {
          kind: 'incident',
          operatorId: first,
          operatorName: 'Lan',
          content: 'Incident report',
          dueDate: '2030-01-13',
          proof: 'data:application/pdf;base64,' + pdf.toString('base64'),
        },
      }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Task attachments exceed 2 MB',
    });
    expect(
      await (
        await fetch(base + '/departure-operations/' + id + '/tasks')
      ).json(),
    ).toMatchObject({ items: [] });
  });

  it('settles internal costs separately from customer funds and forbids cash self-confirmation', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    const path = '/departure-operations/' + departureId;
    const body = {
      completionRevision: '0'.repeat(64),
      collectionsRecorded: true,
      cashReceipted: true,
      hasShortage: false,
      returned: true,
      passengersAccountedFor: true,
      safetyControlled: true,
      emergenciesReceived: true,
      actualReturnAt: '2030-01-12T13:00:00Z',
      outcome: 'changed',
      description: 'Skipped museum',
      dateReason: 'Route changed',
      exceptions: 'Left with family',
    };

    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    expect((await post(path + '/complete', body)).status).toBe(409);
    await startGathering(departureId);

    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    expect(
      (
        await post(path + '/confirm', {
          manifestRevision: reviewed.manifestRevision,
          confirmedAbsentCount: reviewed.unmarkedPassengers,
        })
      ).status,
    ).toBe(204);
    expect(
      (await post(path + '/complete', body, { 'x-test-view-only': '1' }))
        .status,
    ).toBe(403);
    now = new Date('2030-01-13T00:00:00Z');

    const task = {
      kind: 'supplier',
      party: 'Hotel',
      operatorId: '123456781234567812345678',
      content: 'Unbilled',
      dueDate: '2030-01-15',
    };
    const tasks = async () =>
      (await (await fetch(base + path + '/tasks')).json()) as {
        completionRevision: string;
        items: { id: string; proofIds: string[] }[];
      };
    body.completionRevision = (await tasks()).completionRevision;
    const collection = randomUUID();
    const transactionId = randomUUID();
    const cash = {
      ...task,
      kind: 'remittance',
      bookingId: booking.id,
      transactionId,
      amountVnd: 100000000,
    };
    expect(
      (await post(path + '/complete', { ...body, tasks: [cash] })).status,
    ).toBe(409);
    await fixture.postgres.query(
      `INSERT INTO booking_collections(id,booking_id,amount,payment_type,created_by,created_at,idempotency_key,fingerprint) VALUES ($1,$2,100000000,'full','staff',$3,$4,'')`,
      [collection, booking.id, now, randomUUID()],
    );
    await fixture.postgres.query(
      'INSERT INTO booking_receipts(collection_id,payment_id,transaction_id,status_version,cash_holder_id) VALUES($1,$2,$3,1,$4)',
      [collection, randomUUID(), transactionId, task.operatorId],
    );
    await fixture.postgres.query(
      'INSERT INTO booking_refunds(refund_id,booking_id,amount) VALUES($1,$2,5000000)',
      [randomUUID(), booking.id],
    );
    expect(await tasks()).toMatchObject({
      cashReceipts: [
        { transactionId, holderId: task.operatorId, amountVnd: 100000000 },
      ],
      obligations: [{ kind: 'refund', amountVnd: 95000000 - booking.totalVnd }],
    });
    expect(
      (
        await post(path + '/complete', {
          ...body,
          completionRevision: (await tasks()).completionRevision,
          tasks: [
            task,
            { ...task, kind: 'advance', amountVnd: 70000 },
            { ...task, kind: 'reimbursement', amountVnd: 90000 },
            cash,
            {
              kind: 'refund',
              amountVnd: 95000000 - booking.totalVnd,
              bookingId: booking.id,
              content: 'Return excess',
              operatorId: task.operatorId,
              dueDate: task.dueDate,
            },
          ],
        })
      ).status,
    ).toBe(204);
    const { items } = await tasks();
    expect(items).toMatchObject([
      { party: 'Hotel' },
      { kind: 'advance' },
      { kind: 'reimbursement' },
      { holderId: task.operatorId },
      { kind: 'refund' },
    ]);
    const proof =
      'data:application/pdf;base64,' +
      Buffer.from('%PDF-1.4\n%%EOF').toString('base64');

    for (const [index, item] of items.slice(0, 4).entries()) {
      const input = {
        taskId: item.id,
        revision: 1,
        status: 'completed',
        result: 'Paid',
        amountVnd: index === 0 ? 40000 : undefined,
      };

      expect((await post(path + '/tasks', input)).status).toBe(400);
      expect(
        (await post(path + '/tasks', { ...input, result: ' ', proof })).status,
      ).toBe(400);
      expect(
        (
          await post(
            path + '/tasks',
            { ...input, proof },
            { 'x-test-no-finance': '1' },
          )
        ).status,
      ).toBe(403);

      if (index === 3) {
        await fixture.postgres.query(
          'UPDATE booking_receipts SET voided = true WHERE transaction_id = $1',
          [transactionId],
        );
        expect(
          (
            await post(
              path + '/tasks',
              { ...input, proof },
              { 'x-test-actor': task.operatorId },
            )
          ).status,
        ).toBe(403);
        expect(
          (await post(path + '/tasks', { ...input, result: ' ', proof }))
            .status,
        ).toBe(409);
        expect((await tasks()).items[index]).toMatchObject({
          status: 'pending',
          proofIds: [],
        });
        await fixture.postgres.query(
          'UPDATE booking_receipts SET voided = false WHERE transaction_id = $1',
          [transactionId],
        );
      }

      expect((await post(path + '/tasks', { ...input, proof })).status).toBe(
        204,
      );
    }

    const saved = await tasks();
    expect(saved).toMatchObject({
      items: [
        {
          amountVnd: 40000,
          result: 'Paid',
          historyJson: expect.stringContaining('booking-staff'),
        },
        { status: 'completed' },
        { status: 'completed' },
        { status: 'completed' },
        { status: 'pending' },
      ],
      obligations: [{ kind: 'refund', amountVnd: 95000000 - booking.totalVnd }],
    });

    const url = base + path + '/tasks/proofs/' + saved.items[0].proofIds[0];
    expect(await (await fetch(url)).json()).toEqual({ proof });
    const headers = { 'x-test-operations-only': '1' };
    expect((await fetch(url, { headers })).status).toBe(404);
    expect(
      await (await fetch(base + path + '/tasks', { headers })).json(),
    ).toEqual({ items: [] });
  });

  it('completes only returned trips with all passengers safe', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    const path = '/departure-operations/' + departureId;
    const body = {
      completionRevision: '0'.repeat(64),
      collectionsRecorded: true,
      cashReceipted: true,
      hasShortage: false,
      returned: true,
      passengersAccountedFor: true,
      safetyControlled: true,
      emergenciesReceived: true,
      actualReturnAt: '2030-01-12T13:00:00Z',
      outcome: 'changed',
      description: 'Skipped museum',
      dateReason: 'Route changed',
      exceptions: 'Left with family',
    };

    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    expect((await post(path + '/complete', body)).status).toBe(409);
    await startGathering(departureId);

    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    expect(
      (
        await post(path + '/confirm', {
          manifestRevision: reviewed.manifestRevision,
          confirmedAbsentCount: reviewed.unmarkedPassengers,
        })
      ).status,
    ).toBe(204);
    expect(
      (await post(path + '/complete', body, { 'x-test-view-only': '1' }))
        .status,
    ).toBe(403);
    now = new Date('2030-01-13T00:00:00Z');
    await fixture.postgres.query(
      `INSERT INTO tour_locales (tour_id,locale,version,draft_page,published_page,published_at)
    VALUES ($1,'vi',1,'{}','{"durationDays":1}',now())`,
      [fixture.tourId],
    );
    expect(
      await (await fetch(base + path + '?locale=vi')).json(),
    ).toMatchObject({
      operationStatus: 'departed',
      returnOverdue: true,
      expectedReturnDate: '2030-01-12',
      absentPassengers: reviewed.unmarkedPassengers,
    });
    expect(
      (
        await post(path + '/complete', {
          ...body,
          actualReturnAt: '2030-01-12T17:00:00Z',
          dateReason: '',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post(path + '/complete', {
          ...body,
          actualReturnAt: '2030-01-14T17:00:00Z',
        })
      ).status,
    ).toBe(409);

    for (const field of [
      'returned',
      'passengersAccountedFor',
      'safetyControlled',
      'emergenciesReceived',
    ]) {
      expect(
        (await post(path + '/complete', { ...body, [field]: false })).status,
      ).toBe(409);
    }

    expect(
      (await post(path + '/complete', { ...body, description: ' ' })).status,
    ).toBe(400);

    const task = {
      kind: 'complaint',
      content: 'Meals',
      operatorId: '123456781234567812345678',
      dueDate: '2030-01-12',
      bookingId: booking.id,
      amountVnd: 50000,
    };
    const proof =
      'data:application/pdf;base64,' +
      Buffer.from('%PDF-1.4\n%%EOF').toString('base64');
    const incident = {
      ...task,
      proof,
      kind: 'incident',
      content: 'Lost bag',
      dueDate: '2030-01-13',
    };
    const tasks = async () =>
      (await (await fetch(base + path + '/tasks')).json()) as {
        completionRevision: string;
        items: { id: string; revision: number }[];
      };

    expect(await tasks()).toMatchObject({
      obligations: [
        { kind: 'debt', bookingId: booking.id, amountVnd: booking.totalVnd },
      ],
    });

    body.completionRevision = (await tasks()).completionRevision;

    for (const field of ['operatorId', 'dueDate']) {
      expect(
        (
          await post(path + '/complete', {
            ...body,
            tasks: [task, { ...incident, [field]: '' }],
          })
        ).status,
      ).toBe(400);
      expect((await tasks()).items).toEqual([]);
    }

    expect(
      (
        await post(path + '/complete', {
          ...body,
          tasks: [
            task,
            { ...incident, proof: 'data:image/png;base64,ZmFrZQ==' },
          ],
        })
      ).status,
    ).toBe(400);
    expect((await tasks()).items).toEqual([]);
    body.completionRevision = (await tasks()).completionRevision;
    const reviewCollection = randomUUID();
    const transactionId = randomUUID();
    await fixture.postgres.query(
      `INSERT INTO booking_collections (id,booking_id,amount,payment_type,created_by,created_at,idempotency_key,fingerprint)
 VALUES ($1,$2,800000,'deposit','staff',$3,$4,'')`,
      [reviewCollection, booking.id, now, randomUUID()],
    );
    await fixture.postgres.query(
      'INSERT INTO booking_reconciliation(transaction_id,collection_id,amount_vnd) VALUES($1,$2,700000)',
      [transactionId, reviewCollection],
    );
    const review = {
      ...task,
      kind: 'reconciliation',
      transactionId,
      amountVnd: 700000,
    };
    const debt = { ...task, kind: 'debt', amountVnd: booking.totalVnd };
    const finishTrip = () =>
      post(path + '/complete', {
        ...body,
        tasks: [task, incident, debt, review],
      });
    expect((await finishTrip()).status).toBe(409);
    expect((await tasks()).items).toEqual([]);
    body.completionRevision = (await tasks()).completionRevision;

    for (const invalid of [
      { cashReceipted: false },
      { collectionsRecorded: false },
      { hasShortage: true, shortageExplanation: 'Missing cash' },
      {
        hasShortage: true,
        shortageApproved: true,
        shortageResolution: 'Recover cash',
      },
    ]) {
      expect(
        (
          await post(path + '/complete', {
            ...body,
            ...invalid,
            tasks: [debt, review],
          })
        ).status,
      ).toBe(409);
    }

    expect(
      (await post(path + '/complete', { ...body, tasks: [debt] })).status,
    ).toBe(409);
    Object.assign(body, {
      hasShortage: true,
      shortageExplanation: 'Missing cash',
      shortageResolution: 'Recover cash',
      shortageApproved: true,
    });
    expect(
      (
        await post(
          path + '/complete',
          { ...body, tasks: [debt, review] },
          { 'x-test-no-finance': '1' },
        )
      ).status,
    ).toBe(403);
    expect((await tasks()).items).toEqual([]);
    expect(
      (await write('PUT', path + '/operator', { operatorId: task.operatorId }))
        .status,
    ).toBe(204);
    expect((await finishTrip()).status).toBe(409);
    body.completionRevision = (await tasks()).completionRevision;
    const results = await Promise.all([finishTrip(), finishTrip()]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 409]);
    expect((await tasks()).items).toMatchObject([
      {
        ...task,
        operatorName: 'Lan',
        status: 'pending',
        overdue: true,
        revision: 1,
      },
      { kind: 'incident', overdue: false },
      { kind: 'debt', amountVnd: 15800000, status: 'pending' },
      {
        kind: 'reconciliation',
        transactionId,
        amountVnd: 700000,
        status: 'pending',
      },
    ]);
    const restricted = await fetch(base + path + '/tasks', {
      headers: { 'x-test-operations-only': '1' },
    });
    expect(await restricted.json()).toEqual({
      items: [
        expect.objectContaining({ kind: 'complaint' }),
        expect.objectContaining({ kind: 'incident' }),
      ],
    });
    await fixture.postgres.query(
      'UPDATE booking_reconciliation SET resolved=true WHERE transaction_id=$1',
      [transactionId],
    );
    expect((await tasks()).items[3]).toMatchObject({
      status: 'completed',
      revision: 2,
    });
    const debtId = (await tasks()).items[2].id;
    expect(
      (
        await post(path + '/tasks', {
          taskId: debtId,
          revision: 1,
          status: 'completed',
          result: 'Customer claims payment',
        })
      ).status,
    ).toBe(400);
    const adjust = (discountVnd: number) =>
      post('/bookings/' + booking.id + '/adjust-price', {
        discountVnd,
        discountReason: 'Reduced services',
      });
    expect((await adjust(800000)).status).toBe(201);
    expect((await tasks()).items[2]).toMatchObject({
      amountVnd: 15000000,
      status: 'pending',
    });
    const collection = randomUUID();
    await fixture.postgres.query(
      `INSERT INTO booking_collections (id,booking_id,amount,payment_type,created_by,created_at,idempotency_key,fingerprint)
    VALUES ($1,$2,15000000,'deposit','staff',$3,$4,'')`,
      [collection, booking.id, now, randomUUID()],
    );
    await fixture.postgres.query(
      'INSERT INTO booking_receipts(collection_id,payment_id,transaction_id,status_version,voided) VALUES($1,$2,$3,1,false)',
      [collection, randomUUID(), randomUUID()],
    );
    expect((await tasks()).items[2]).toMatchObject({
      id: debtId,
      amountVnd: 0,
      status: 'completed',
      revision: 3,
    });
    await fixture.postgres.query(
      'UPDATE booking_receipts SET voided=true WHERE collection_id=$1',
      [collection],
    );
    expect((await tasks()).items[2]).toMatchObject({
      id: debtId,
      amountVnd: 15000000,
      status: 'pending',
      revision: 4,
    });
    const saved = (await tasks()).items[1] as { proofIds?: string[] };
    expect(saved).not.toHaveProperty('proof');
    expect(saved.proofIds).toHaveLength(1);
    const proofUrl = '/tasks/proofs/' + saved.proofIds?.[0];
    expect(
      (
        await fetch(
          base +
            '/departure-operations/' +
            (await fixture.departure()) +
            proofUrl,
        )
      ).status,
    ).toBe(404);
    const download = await fetch(base + path + proofUrl);
    expect(download.headers.get('cache-control')).toContain('no-store');
    expect(await download.json()).toEqual({ proof });

    const other = (await tasks()).items[1];
    expect(
      (
        await post(path + '/tasks', {
          taskId: other.id,
          revision: 1,
          status: 'completed',
          result: 'Luggage recovered',
        })
      ).status,
    ).toBe(204);
    const taskId = (await tasks()).items[0].id;
    const change = {
      taskId,
      revision: 1,
      status: 'processing',
      dueDate: '2030-01-15',
    };
    const update = path + '/tasks';
    expect(
      (await post(update, change, { 'x-test-view-only': '1' })).status,
    ).toBe(403);
    expect((await post(update, change)).status).toBe(400);
    expect(
      (await post(update, { ...change, reason: 'Waiting for partner' })).status,
    ).toBe(204);
    expect((await post(update, { ...change, reason: 'Stale' })).status).toBe(
      409,
    );
    const finish = { taskId, revision: 2, status: 'completed' };
    expect((await post(update, finish)).status).toBe(400);
    expect(
      (await post(update, { ...finish, result: 'Replaced meal' })).status,
    ).toBe(204);
    const done = (await tasks()).items[0] as { historyJson?: string };
    expect(done).toMatchObject({
      status: 'completed',
      result: 'Replaced meal',
      overdue: false,
    });
    expect(JSON.parse(done.historyJson ?? '[]')).toMatchObject([
      { status: 'pending' },
      { reason: 'Waiting for partner', operatorName: 'Lan' },
      { actorUserId: 'booking-staff', result: 'Replaced meal' },
    ]);

    expect(
      await (await fetch(base + path + '?locale=vi')).json(),
    ).toMatchObject({ operationStatus: 'completed', returnOverdue: false });
    const aggregateUrl = base + '/departure-operations/tasks/all';
    expect(
      (
        await fetch(aggregateUrl, {
          headers: { 'x-test-actor': 'customer-owner' },
        })
      ).status,
    ).toBe(403);

    const late = { ...task, content: 'Late complaint', dueDate: '2030-01-13' };
    expect(
      (await post(path + '/tasks/new', late, { 'x-test-view-only': '1' }))
        .status,
    ).toBe(403);
    expect(
      (
        await post(
          path + '/tasks/new',
          { ...late, kind: 'supplier', party: 'Hotel' },
          { 'x-test-operations-only': '1' },
        )
      ).status,
    ).toBe(403);

    expect((await post(path + '/tasks/new', late)).status).toBe(204);
    const aggregate = await fetch(aggregateUrl, {
      headers: { 'x-test-actor': task.operatorId },
    });
    expect(aggregate.status).toBe(200);
    const added = (await tasks()).items.at(-1);
    expect(added).toMatchObject({ content: late.content, overdue: false });
    const summary = (await aggregate.json()) as {
      progress: Record<string, { open: number }>;
    };
    expect(summary.progress[departureId].open).toBeGreaterThan(0);
    expect(summary).toMatchObject({
      canViewAll: true,
      items: expect.arrayContaining([
        expect.objectContaining({
          id: added?.id,
          content: late.content,
          mine: true,
          departureId,
          dueToday: true,
          overdue: false,
        }),
      ]),
    });
    const staffHeaders = { 'x-test-role': 'operator' };
    const ownHeaders = { ...staffHeaders, 'x-test-actor': task.operatorId };
    const unassignedStaff = await (
      await fetch(aggregateUrl, { headers: staffHeaders })
    ).json();
    expect(unassignedStaff).toEqual({
      canViewAll: false,
      items: [],
      progress: {},
    });
    const ownSummary = await (
      await fetch(aggregateUrl, { headers: ownHeaders })
    ).json();
    expect(ownSummary).toMatchObject({
      canViewAll: false,
      items: expect.arrayContaining([
        expect.objectContaining({ id: added?.id, mine: true }),
      ]),
    });
    const otherTasks = await (
      await fetch(base + path + '/tasks', { headers: staffHeaders })
    ).json();
    expect(otherTasks).toMatchObject({ items: [] });
    expect(
      (await fetch(base + path + proofUrl, { headers: staffHeaders })).status,
    ).toBe(404);
    expect(
      (await fetch(base + path + proofUrl, { headers: ownHeaders })).status,
    ).toBe(200);
    expect(
      (
        await post(
          update,
          {
            taskId: added?.id,
            revision: added?.revision,
            status: 'processing',
          },
          staffHeaders,
        )
      ).status,
    ).toBe(403);
    const previous = (await (
      await fetch(aggregateUrl, { headers: { 'x-test-operations-only': '1' } })
    ).json()) as typeof summary;
    expect(
      (
        await post(update, {
          taskId: added?.id,
          revision: added?.revision,
          status: 'completed',
          result: 'Resolved',
        })
      ).status,
    ).toBe(204);
    const refreshed = await (
      await fetch(aggregateUrl, { headers: { 'x-test-operations-only': '1' } })
    ).json();
    expect(refreshed).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          id: added?.id,
          status: 'completed',
          overdue: false,
          dueToday: false,
        }),
      ]),
    });
    expect((refreshed as typeof summary).progress[departureId]?.open ?? 0).toBe(
      previous.progress[departureId].open - 1,
    );
    expect((await post(path + '/complete', body)).status).toBe(409);
    expect(
      await (await fetch(base + '/departures/' + departureId)).json(),
    ).toMatchObject({ operationStatus: 'completed', status: 'closed' });
    const history = (await (
      await fetch(base + path + '/history')
    ).json()) as DepartureOperationHistoryResponse;
    const entries = history.items.filter(
      (item) => item.action === 'departure_completed',
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      actorUserId: 'booking-staff',
      occurredAt: now.toISOString(),
    });
    await fixture.postgres.query(
      "DELETE FROM tour_locales WHERE tour_id=$1 AND locale='vi'",
      [fixture.tourId],
    );
    expect(JSON.parse(entries[0].detailsJson)).toMatchObject({
      shortageExplanation: 'Missing cash',
      shortageResolution: 'Recover cash',
      actualReturnAt: '2030-01-12T13:00:00.000Z',
      outcome: 'changed',
      exceptions: 'Left with family',
    });
    const reopen = path + '/reopen-completion';
    const restrictedHistory = await fetch(base + path + '/history', {
      headers: { 'x-test-operations-only': '1' },
    });
    expect(restrictedHistory.status).toBe(200);
    expect(await restrictedHistory.text()).not.toMatch(
      /Missing cash|Recover cash/,
    );
    const reason = 'Correct return time';
    const handedOver = await tasks();

    expect(
      (await post(reopen, { reason }, { 'x-test-view-only': '1' })).status,
    ).toBe(403);
    expect((await post(reopen, { reason: '  ' })).status).toBe(400);
    expect(
      (await post(reopen, { reason }, { 'x-test-no-reopen': '1' })).status,
    ).toBe(204);
    expect((await post(reopen, { reason })).status).toBe(409);
    expect(
      await (await fetch(base + '/departures/' + departureId)).json(),
    ).toMatchObject({ operationStatus: 'departed', status: 'closed' });
    expect(await (await fetch(base + path)).json()).toMatchObject({
      previouslyCompleted: true,
    });
    expect(
      (
        await post(path + '/complete', {
          ...body,
          actualReturnAt: '2030-01-12T12:00:00Z',
          tasks: [task],
          completionRevision: (await tasks()).completionRevision,
        })
      ).status,
    ).toBe(204);
    expect(await tasks()).toEqual(handedOver);

    const corrected = (await (
      await fetch(base + path + '/history')
    ).json()) as DepartureOperationHistoryResponse;
    expect(corrected.items).toEqual(
      expect.arrayContaining([
        entries[0],
        expect.objectContaining({
          action: 'departure_reopened',
          actorUserId: 'booking-staff',
          detailsJson: expect.stringContaining(reason),
        }),
        expect.objectContaining({
          action: 'departure_completed',
          detailsJson: expect.stringContaining('2030-01-12T12:00:00.000Z'),
        }),
      ]),
    );
  });

  it('reopens a departed trip for attendance with a reason and keeps sales closed', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    const path = '/departure-operations/' + departureId;
    const reason = 'Correct the passenger count';

    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    expect((await post(path + '/reopen', { reason })).status).toBe(409);
    await startGathering(departureId);

    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    expect(
      (
        await post(path + '/confirm', {
          manifestRevision: reviewed.manifestRevision,
          confirmedAbsentCount: reviewed.unmarkedPassengers,
        })
      ).status,
    ).toBe(204);
    expect(
      (await post(path + '/reopen', { reason }, { 'x-test-no-reopen': '1' }))
        .status,
    ).toBe(403);
    expect((await post(path + '/reopen', { reason: '   ' })).status).toBe(400);
    expect(
      (await post(path + '/reopen', { reason: '  ' + reason + '  ' })).status,
    ).toBe(204);
    expect(
      await (await fetch(base + '/departures/' + departureId)).json(),
    ).toMatchObject({ operationStatus: 'gathering', status: 'closed' });

    const updated = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    expect((await fetch(base + path + '/cancellation')).status).toBe(409);
    expect(updated.unmarkedPassengers).toBe(0);
    expect(updated.manifestRevision).not.toBe(reviewed.manifestRevision);
    const history = (await (
      await fetch(base + path + '/history')
    ).json()) as DepartureOperationHistoryResponse;
    expect(history.items).toContainEqual(
      expect.objectContaining({
        action: 'departure_reopened',
        actorUserId: 'booking-staff',
        detailsJson: expect.stringContaining(reason),
      }),
    );
    const [audit] = await fixture.postgres.query<{ event: unknown }[]>(
      `SELECT event FROM audit_outbox
        WHERE event->'target'->>'id' = $1 AND event->>'action' = 'departure.reopen'`,
      [departureId],
    );
    expect(audit?.event).toMatchObject({
      actor: { userId: 'booking-staff' },
      changes: {
        details: {
          fields: [
            { name: 'operationStatus', before: 'departed', after: 'gathering' },
            { name: 'reopenReason' },
          ],
        },
      },
    });
    const manifest = (await (
      await fetch(base + path + '/manifest')
    ).json()) as DepartureManifestResponse;
    expect(
      manifest.groups[0].rows.every((row) => row.attendanceStatus === 'absent'),
    ).toBe(true);
    expect(
      (
        await write('PUT', path + '/attendance', {
          bookingId: booking.id,
          rowKey: manifest.groups[0].rows[0].key,
          status: 'unmarked',
        })
      ).status,
    ).toBe(204);
    const corrected = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    expect(corrected.unmarkedPassengers).toBe(1);

    expect(
      (
        await post(path + '/confirm', {
          manifestRevision: corrected.manifestRevision,
          confirmedAbsentCount: corrected.unmarkedPassengers,
        })
      ).status,
    ).toBe(204);
  });

  it('confirms the reviewed manifest, marks empty seats absent and closes sales', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    const bookingPath = '/bookings/' + booking.id;
    const passengers = [{ name: 'Thanh Nguyen', ageGroup: 'adult' }];
    expect(
      (await write('PATCH', bookingPath + '/passengers', { passengers }))
        .status,
    ).toBe(200);
    await startGathering(departureId);

    const path = '/departure-operations/' + departureId;
    const manifest = (await (
      await fetch(base + path + '/manifest')
    ).json()) as DepartureManifestResponse;
    expect(
      (
        await write('PUT', path + '/attendance', {
          bookingId: booking.id,
          rowKey: manifest.groups[0].rows[0].key,
          status: 'present',
        })
      ).status,
    ).toBe(204);
    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    const request = {
      manifestRevision: reviewed.manifestRevision,
      confirmedAbsentCount: reviewed.unmarkedPassengers,
    };

    expect(
      (await post(path + '/confirm', request, { 'x-test-view-only': '1' }))
        .status,
    ).toBe(403);
    expect(
      (await post(path + '/confirm', { ...request, confirmedAbsentCount: 0 }))
        .status,
    ).toBe(409);
    const confirmed = await post(path + '/confirm', request);
    expect({ status: confirmed.status, body: await confirmed.text() }).toEqual({
      status: 204,
      body: '',
    });
    expect(await (await fetch(base + path)).json()).toMatchObject({
      operationStatus: 'departed',
      presentPassengers: 1,
      absentPassengers: 3,
    });
    expect(await (await fetch(base + path + '/manifest')).json()).toMatchObject(
      {
        groups: [
          {
            bookingId: booking.id,
            rows: ['present', 'absent', 'absent', 'absent'].map(
              (attendanceStatus) => ({ attendanceStatus }),
            ),
          },
        ],
      },
    );
    expect(await (await fetch(base + path + '/history')).json()).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ action: 'departure_confirmed' }),
      ]),
    });

    expect(
      await (await fetch(base + '/departures/' + departureId)).json(),
    ).toMatchObject({ status: 'closed' });
    expect(
      await fixture.postgres.query(
        "SELECT event FROM audit_outbox WHERE event->'target'->>'id' = $1 AND event->>'action' = 'departure.confirm'",
        [departureId],
      ),
    ).toHaveLength(1);

    const otherDeparture = await fixture.departure();
    const otherBooking = await create(otherDeparture);
    const changes = [
      write('PATCH', '/departures/bulk-status', {
        ids: [departureId],
        status: 'open',
      }),
      write('PATCH', '/departures/' + departureId, {
        tourId: fixture.tourId,
        departureDate: '2030-01-12',
        capacity: 16,
        priceVnd: 7900000,
        status: 'open',
      }),
      post(bookingPath + '/cancel', { reason: 'customer_requested' }),
      post(bookingPath + '/change-departure', { departureId: otherDeparture }),
      post('/bookings/' + otherBooking.id + '/change-departure', {
        departureId,
      }),
      write('PATCH', bookingPath + '/counts', {
        adultCount: 1,
        childCount: 1,
        infantCount: 1,
        reason: 'Reduction',
      }),
      write('PATCH', bookingPath + '/passengers', { passengers: [] }),
      write('PUT', path + '/attendance', {
        bookingId: booking.id,
        status: 'unmarked',
      }),
    ];
    expect((await Promise.all(changes)).map(({ status }) => status)).toEqual(
      Array(8).fill(409),
    );
    expect(
      (await fixture.create({ ...fixture.body, departureId })).status,
    ).toBe(400);
    expect(await (await fetch(base + bookingPath)).json()).toMatchObject({
      status: 'confirmed',
      departureOperationStatus: 'departed',
    });
  });

  it('refreshes the passenger snapshot after waiting for a concurrent passenger edit', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    const bookingPath = '/bookings/' + booking.id;
    const path = '/departure-operations/' + departureId;
    expect((await post(bookingPath + '/confirm', {})).status).toBe(201);
    await startGathering(departureId);

    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    const blocker = fixture.postgres.createQueryRunner();
    await blocker.connect();
    await blocker.startTransaction();
    await blocker.query('SELECT id FROM departures WHERE id = $1 FOR UPDATE', [
      departureId,
    ]);
    const [{ pid }] = await blocker.query('SELECT pg_backend_pid() AS pid');
    const waitForBlocked = async (count: number) => {
      const deadline = Date.now() + 5000;

      while (Date.now() < deadline) {
        const [{ waiting }] = await fixture.postgres.query<
          { waiting: number }[]
        >(
          `SELECT count(*)::integer AS waiting FROM pg_stat_activity
             WHERE $1 = ANY(pg_blocking_pids(pid)) OR EXISTS (
               SELECT 1 FROM unnest(pg_blocking_pids(pid)) blocked(pid)
               WHERE $1 = ANY(pg_blocking_pids(blocked.pid))
             )`,
          [pid],
        );

        if (waiting >= count) {
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      throw new Error('Departure requests did not wait for the departure lock');
    };

    const edited = write('PATCH', bookingPath + '/passengers', {
      passengers: [{ name: 'Newly named guest', ageGroup: 'adult' }],
    });
    let confirmed: Promise<Response> | undefined;

    try {
      await waitForBlocked(1);
      confirmed = post(path + '/confirm', {
        manifestRevision: reviewed.manifestRevision,
        confirmedAbsentCount: reviewed.unmarkedPassengers,
      });
      await waitForBlocked(2);
      await blocker.commitTransaction();

      expect((await edited).status).toBe(200);
      const response = await confirmed;
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({
        message: 'DEPARTURE_MANIFEST_CHANGED',
      });
    } finally {
      if (blocker.isTransactionActive) {
        await blocker.rollbackTransaction();
      }

      await blocker.release();
      await Promise.allSettled([edited, confirmed]);
    }

    expect(await (await fetch(base + path)).json()).toMatchObject({
      operationStatus: 'gathering',
      unmarkedPassengers: 4,
      absentPassengers: 0,
    });
  });

  it('rolls back absent attendance and both statuses when the sale update fails', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    await startGathering(departureId);

    const path = '/departure-operations/' + departureId;
    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    await fixture.postgres.query(
      "ALTER TABLE departures ADD CONSTRAINT reject_departure_confirmation CHECK (operation_status <> 'departed') NOT VALID",
    );

    try {
      const failed = await post(path + '/confirm', {
        manifestRevision: reviewed.manifestRevision,
        confirmedAbsentCount: reviewed.unmarkedPassengers,
      });
      expect(failed.status).toBe(500);
    } finally {
      await fixture.postgres.query(
        'ALTER TABLE departures DROP CONSTRAINT reject_departure_confirmation',
      );
    }

    expect(await (await fetch(base + path)).json()).toMatchObject({
      operationStatus: 'gathering',
      unmarkedPassengers: 4,
      absentPassengers: 0,
    });
    expect(
      await (await fetch(base + '/departures/' + departureId)).json(),
    ).toMatchObject({ status: 'open' });
    expect(await (await fetch(base + path + '/history')).json()).toMatchObject({
      items: expect.not.arrayContaining([
        expect.objectContaining({ action: 'departure_confirmed' }),
      ]),
    });
  });

  it('reports a live hold until 23:59 in Vietnam, then permits a review with unnamed passengers and unpaid confirmed balances', async () => {
    const departureId = fixture.departureId;
    const pending = await create(departureId);
    const confirmed = await create(departureId);
    expect(
      (await post('/bookings/' + confirmed.id + '/confirm', {})).status,
    ).toBe(201);

    expect((await readiness(departureId)).status).toBe(409);
    now = new Date('2030-01-11T15:00:00.000Z');
    await startGathering(departureId);
    expect(
      (
        await readiness(departureId, {
          'x-test-operations-only': '1',
          'x-test-view-only': '1',
        })
      ).status,
    ).toBe(403);

    const blocked = await readiness(departureId);
    expect(blocked.status).toBe(200);
    expect(await blocked.json()).toMatchObject({
      departureId,
      ready: false,
      blockers: [
        {
          type: 'active_hold',
          bookingId: pending.id,
          bookingCode: pending.code,
          sourceDepartureId: departureId,
          holdExpiresAt: '2030-01-11T16:59:00.000Z',
        },
      ],
      unmarkedPassengers: 4,
    });

    const blockedConfirmation = await post(
      '/departure-operations/' + departureId + '/confirm',
      {
        manifestRevision: '0'.repeat(64),
        confirmedAbsentCount: 0,
      },
    );
    expect(blockedConfirmation.status).toBe(409);
    expect(await blockedConfirmation.json()).toMatchObject({
      message: 'DEPARTURE_CONFIRMATION_BLOCKED',
    });

    now = new Date('2030-01-11T16:59:00.000Z');
    const available = await readiness(departureId);
    expect(available.status).toBe(200);
    expect(await available.json()).toMatchObject({
      ready: true,
      blockers: [],
      unmarkedPassengers: 4,
    });
    expect(
      await (await fetch(base + '/departure-operations/' + departureId)).json(),
    ).toMatchObject({ operationStatus: 'gathering' });
    expect(
      await fixture.postgres.query(
        'SELECT status FROM bookings WHERE id = $1',
        [pending.id],
      ),
    ).toEqual([{ status: 'pending' }]);
  });

  it('shows cancellation and move requests separately and allows only booking staff to resolve them', async () => {
    const source = await fixture.departure(16);
    const target = await fixture.departure();
    const owner = { 'x-test-actor': 'customer-owner' };
    const first = await create(source, {
      customerUserId: owner['x-test-actor'],
    });
    const second = await create(source, {
      customerUserId: owner['x-test-actor'],
    });
    const third = await create(source, {
      customerUserId: owner['x-test-actor'],
    });

    for (const booking of [first, second, third]) {
      expect(
        (await post('/bookings/' + booking.id + '/confirm', {})).status,
      ).toBe(201);
    }

    for (const booking of [first, third]) {
      expect(
        (
          await post(
            '/account/bookings/' + booking.id + '/cancellation-request',
            {
              reason: 'customer_requested',
            },
            owner,
          )
        ).status,
      ).toBe(201);
    }

    expect(
      (
        await post(
          '/account/bookings/' + second.id + '/departure-change-request',
          {
            departureId: target,
            expectedDepartureDate: '2030-01-12',
            expectedTotalVnd: 15800000,
            expectedPriceDifferenceVnd: 0,
          },
          owner,
        )
      ).status,
    ).toBe(201);

    await startGathering(source);
    await startGathering(target);
    const sourceResult = (await (
      await readiness(source)
    ).json()) as DepartureReadiness;
    const targetResult = (await (
      await readiness(target)
    ).json()) as DepartureReadiness;

    expect(sourceResult.ready).toBe(false);
    expect(sourceResult.blockers).toMatchObject([
      {
        type: 'cancellation',
        bookingId: first.id,
        bookingCode: first.code,
        sourceDepartureId: source,
        requestId: expect.any(String),
      },
      {
        type: 'cancellation',
        bookingId: third.id,
        bookingCode: third.code,
        sourceDepartureId: source,
        requestId: expect.any(String),
      },
      {
        type: 'outgoing_change',
        bookingId: second.id,
        bookingCode: second.code,
        sourceDepartureId: source,
        proposedDepartureId: target,
        requestId: expect.any(String),
      },
    ]);
    const [cancellation, expiresAtMidnight, move] = sourceResult.blockers;
    expect(targetResult.ready).toBe(false);
    expect(targetResult.blockers).toEqual([
      { ...move, type: 'incoming_change' },
    ]);

    const decision = {
      decision: 'rejected',
      reason: 'Reviewed with the customer',
    };
    const cancelPath =
      '/bookings/' +
      first.id +
      '/cancellation-requests/' +
      cancellation.requestId +
      '/resolve';
    expect(
      (await post(cancelPath, decision, { 'x-test-operations-only': '1' }))
        .status,
    ).toBe(403);
    expect((await post(cancelPath, decision)).status).toBe(201);
    expect(await (await readiness(source)).json()).toMatchObject({
      ready: false,
      blockers: [expiresAtMidnight, move],
    });

    const movePath =
      '/bookings/' +
      second.id +
      '/departure-change-requests/' +
      move.requestId +
      '/resolve';
    expect(
      (await post(movePath, decision, { 'x-test-operations-only': '1' }))
        .status,
    ).toBe(403);
    expect((await post(movePath, decision)).status).toBe(201);
    expect(await (await readiness(target)).json()).toMatchObject({
      ready: true,
      blockers: [],
    });
    expect(await (await readiness(source)).json()).toMatchObject({
      ready: false,
      blockers: [expiresAtMidnight],
    });

    now = new Date('2030-01-11T17:00:00.000Z');
    expect(await (await readiness(source)).json()).toMatchObject({
      ready: true,
      blockers: [],
      unmarkedPassengers: 12,
    });
    expect(
      await fixture.postgres.query(
        'SELECT status FROM booking_customer_requests WHERE id = $1',
        [expiresAtMidnight.requestId],
      ),
    ).toEqual([{ status: 'pending' }]);
  });
});
