import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { Controller, Post } from '@nestjs/common';
import { Redis } from 'ioredis';
import { of } from 'rxjs';

import { RedisProvider } from '@common/configuration/redis.config';
import { BookingSagaConfiguration } from '@booking/config/saga.configuration';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { SagasController } from '@bff/booking/controllers/sagas.controller';
import { NotificationEventsController } from '@bff/notification/controllers/notification-events.controller';
import { NotificationEventsService } from '@bff/notification/services/notification-events.service';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import {
  describeNotifications,
  notificationFixture,
} from '@bff/test/fixtures/notification.fixture';

describeNotifications('Saga alerts over Kafka and the staff inbox', () => {
  const booking = bookingFixture();
  const view = ['UI:dashboard', 'UI:dashboard/sagas', 'saga.read'];
  const payments = [...view, 'UI:dashboard/payments', 'payment.read'];
  const retry = [...payments, 'saga.retry', 'payment.sync'];
  const staff = new Map([
    ['retry', retry],
    ['resolve', [...payments, 'saga.resolve']],
    ['reader', view],
    ['missing-sync', [...payments, 'saga.retry']],
  ]);
  const inbox = notificationFixture({
    getService: () => ({
      listStaffPermissions: ({ userId }: { userId?: string }) =>
        of({
          items: [...staff]
            .filter(([id]) => !userId || userId === id)
            .map(([userId, permissions]) => ({ userId, permissions })),
        }),
    }),
  });
  const subscriber = new Redis(
    process.env['BOOKING_TEST_REDIS_URL'] ?? 'redis://127.0.0.1:6379',
    { lazyConnect: true, autoResubscribe: false, enableOfflineQueue: false },
  );
  let base: string;
  let now = new Date('2029-12-03T03:00:00Z');
  let online = false;

  @Controller('fixture')
  class BrowserActions {
    @Post('checkout')
    async checkout() {
      const id = await start('BookingCheckoutSaga', {
        paymentChoice: 'full',
        holdExpiresAt: new Date(now.getTime() + 1800000).toISOString(),
      });
      await booking.runAnotherSagaWorker();

      return { id };
    }

    @Post('revoke')
    revoke() {
      staff.set('resolve', []);
    }
  }

  beforeAll(async () => {
    await booking.initialize();
    const http = await inbox.initialize();

    base = await booking.start({
      now: () => now,
      permissions: (request) =>
        staff.get(request.get('x-test-actor') ?? '') ?? [],
      rpc: {
        providers: [
          {
            provide: BookingSagaConfiguration,
            useValue: { ...new BookingSagaConfiguration(), syncAttempts: 2 },
          },
          {
            provide: BookingPaymentService,
            useValue: {
              async syncDepartureChange() {
                if (!online) {
                  throw new Error('secret@example.test');
                }
              },

              async issueCheckout() {
                throw new Error('Response lost');
              },

              async verifyCheckout() {
                return;
              },
            },
          },
        ],
      },
      http: {
        controllers: [
          ...http.controllers,
          SagasController,
          NotificationEventsController,
          BrowserActions,
        ],
        providers: [
          ...http.providers,
          NotificationEventsService,
          {
            provide: RedisProvider,
            useValue: { createClient: () => subscriber },
          },
        ],
      },
    });
    await booking.stopSagaWorker();
    await inbox.serve(booking.client);
    await inbox.publishFrom(booking.postgres);
  }, 30000);

  afterAll(async () => {
    subscriber.disconnect();
    await inbox.close();
    await booking.close();
  }, 30000);

  async function start(name: string, input: object) {
    const { definitions, service } = booking.sagas;
    const definition = definitions.find((item) => item.name === name);

    if (!definition) {
      throw new Error('Missing definition ' + name);
    }

    return service.start(definition, { bookingId: randomUUID(), ...input });
  }

  function detail(id: string, actor: string) {
    return fetch(base + '/sagas/' + id, { headers: { 'x-test-actor': actor } });
  }

  async function sync(recover: boolean) {
    online = false;
    const id = await start('BookingDepartureChangeSaga', {
      collectionIds: [randomUUID()],
    });
    await booking.runAnotherSagaWorker();
    now = new Date(now.getTime() + 1000);
    online = recover;
    await booking.runAnotherSagaWorker();

    return id;
  }

  it('keeps progress through Notification downtime and delivers a replay only once to current handlers', async () => {
    const recovered = await sync(true);
    const waiting = await start('BookingCheckoutSaga', {});
    await booking.runAnotherSagaWorker();
    await booking.runAnotherSagaWorker();

    expect(await (await detail(recovered, 'reader')).json()).toMatchObject({
      status: 'succeeded',
    });
    expect(await (await detail(waiting, 'reader')).json()).toMatchObject({
      status: 'waiting',
    });

    let id = '';
    const replay = await inbox.serveDuringOutage(async () => {
      id = await sync(false);
      expect(await (await detail(id, 'retry')).json()).toMatchObject({
        status: 'reconciling',
        target: { step: 'syncBookingLimits', action: 'retry' },
      });
    });

    await replay();
    await replay();

    const result = await inbox.list(base, 'retry');
    expect(result.unreadCount).toBe(1);
    expect(result.items).toEqual([
      expect.objectContaining({
        type: 'SAGA_INTERVENTION_REQUIRED',
        target: { kind: 'SAGA', id },
        data: { step: 'syncBookingLimits', action: 'retry' },
      }),
    ]);

    for (const actor of ['resolve', 'reader', 'missing-sync']) {
      expect((await inbox.list(base, actor)).total).toBe(0);
    }

    staff.set('retry', view);
    expect((await inbox.list(base, 'retry')).total).toBe(0);
    expect(
      (await inbox.markRead(base, 'retry', result.items[0].id)).status,
    ).toBe(404);
    expect(await (await detail(id, 'retry')).json()).not.toHaveProperty(
      'target',
    );
    staff.set('retry', []);
    expect((await detail(id, 'retry')).status).toBe(403);
    staff.set('retry', retry);
  }, 70000);

  const browser = process.env['PLAYWRIGHT_MODULE'] ? it : it.skip;
  browser(
    'alerts a resolver over SSE and opens the exact checkout from the bell',
    async () => {
      try {
        await promisify(execFile)(
          process.execPath,
          ['--test', 'test/saga-notifications-browser.test.mjs'],
          {
            cwd: resolve(process.cwd(), '../client'),
            env: {
              ...process.env,
              SAGA_ALERT_BFF: base,
              SAGA_ALERT_ACCESS: JSON.stringify(Object.fromEntries(staff)),
            },
          },
        );
      } catch (error) {
        const failure = error as Error & { stdout?: string; stderr?: string };

        throw new Error(
          [failure.message, failure.stdout, failure.stderr].join('\n'),
          { cause: error },
        );
      }
    },
    240000,
  );
});
