import { randomBytes, randomUUID } from 'node:crypto';
import { of } from 'rxjs';

import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import {
  notificationFixture,
  describeNotifications,
} from '@bff/test/fixtures/notification.fixture';
import { transfer } from '@payment/test/booking-payment.fixture';
import { PaymentFixture } from '@payment/test/payment-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';

const describeReconciliation = process.env['PAYMENT_TEST_DATABASE_URL']
  ? describeNotifications
  : describe.skip;

describeReconciliation('Reconciliation notices through BFF HTTP', () => {
  const read = ['UI:dashboard/transactions', 'payment.read'];
  const handlers = Array.from({ length: 5 }, () =>
    randomBytes(12).toString('hex'),
  );
  const staff = new Map(
    handlers.map((id) => [id, [...read, 'payment.reconcile']]),
  );
  staff.set('viewer', read);
  const inbox = notificationFixture({
    getService: () => ({
      listStaffPermissions: () =>
        of({
          items: [...staff].map(([userId, permissions]) => ({
            userId,
            permissions,
          })),
        }),
    }),
  });
  const booking = bookingFixture();
  const secret = randomUUID();
  const payment = new PaymentFixture({
    PAYMENT_MODE: 'test',
    PAYMENT_TEST_BANK_CODE: 'Vietcombank',
    PAYMENT_TEST_ACCOUNT_NUMBER: '0012345678',
    PAYMENT_TEST_ACCOUNT_NAME: 'TAI KHOAN THU',
    PAYMENT_TEST_WEBHOOK_SECRET: secret,
    PAYMENT_TEST_API_TOKEN: randomUUID(),
  });
  const bank = new PaymentHttpFixture();
  let base: string;

  beforeAll(async () => {
    await payment.start();
    await bank.start(payment);
    await booking.initialize();
    const http = await inbox.initialize();
    await inbox.serve();
    await inbox.publishFrom(payment.postgres, 'payment');
    base = await booking.start({
      http,
      now: () => new Date(),
      permissions: () => [],
    });
  }, 30000);

  afterAll(async () => {
    await inbox.close();
    await booking.close();
    await bank.close();
    await payment.close();
  }, 30000);

  it('opens unmatched incoming transfers for five handlers and resolves the same work for all', async () => {
    await transfer(bank.base, secret, 73531, 'No matching code');
    const open = await inbox.waitForCount(base, handlers[0], 1);
    const [notice] = open.items;
    expect(notice).toMatchObject({
      priority: 'ATTENTION',
      type: 'TRANSACTION_RECONCILIATION_REQUIRED',
      target: { kind: 'TRANSACTION' },
    });
    expect((await inbox.list(base, 'viewer')).items).toHaveLength(0);
    await inbox.markRead(base, handlers[0], notice.id);
    expect((await inbox.list(base, handlers[0])).unreadCount).toBe(0);
    expect((await inbox.list(base, handlers[1])).unreadCount).toBe(1);

    const resolve = (reason: string) =>
      fetch(
        bank.base + '/payments/transactions/' + notice.target?.id + '/resolve',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization:
              'Bearer ' +
              bank.transactionToken('payment.reconcile', handlers[1]),
          },
          body: JSON.stringify({ reason }),
        },
      );
    expect((await resolve('')).status).toBe(400);
    expect((await inbox.list(base, handlers[1])).unreadCount).toBe(1);
    expect((await resolve('Verified bank statement')).status).toBe(200);
    await transfer(bank.base, secret, 73531, 'No matching code');
    await inbox.waitForCount(base, handlers[1], 0);

    for (const handler of handlers) {
      const done = await inbox.list(base, handler);
      expect(done.items).toHaveLength(1);
      expect(done.items[0].data).toMatchObject({
        workStatus: 'PROCESSED',
        workChangedAt: expect.any(String),
        workChangedBy: handlers[1],
      });
      expect(done.unreadCount).toBe(0);
    }

    staff.delete(handlers[0]);
    expect((await inbox.list(base, handlers[0])).items).toHaveLength(0);
  }, 35000);
});
