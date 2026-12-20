import { randomBytes } from 'node:crypto';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import {
  createPaymentRequest,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'];
const describeAudit =
  mongoUri && process.env['PAYMENT_TEST_DATABASE_URL']
    ? describe
    : describe.skip;

describeAudit('Manual reconciliation audit through BFF', () => {
  const history = new AuditHistoryFixture(mongoUri ?? '');
  const kafka = new PaymentKafkaFixture();
  const fixture = new PaymentFixture({}, kafka);
  const http = new PaymentHttpFixture();
  const userId = randomBytes(12).toString('hex');

  beforeAll(async () => {
    await history.start();
    await kafka.createTopic(kafka.topics.reconciled);
    await kafka.createTopic(kafka.topics.cancelled);
    await kafka.createTopic(kafka.topics.expired);
    await kafka.createTopic(kafka.topics.reconciliationRequired);
    await kafka.createTopic(kafka.topics.succeeded);
    fixture.producerOptions = {
      mode: 'BOTH',
      startPosition: 'EARLIEST',
    };
    await fixture.start();
    await http.start(fixture);
  }, 40000);

  afterAll(async () => {
    await http.close();
    await fixture.close();
    await kafka.close();
    await history.close();
  }, 30000);

  function reconcile(transactionId: string, paymentId?: string) {
    const action = paymentId ? 'confirm' : 'resolve';

    return fetch(
      http.base + '/payments/transactions/' + transactionId + '/' + action,
      {
        method: 'POST',
        headers: {
          Authorization:
            'Bearer ' + http.transactionToken('payment.reconcile', userId),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          paymentId,
          reason: 'private-reconciliation-note',
          actorUserId: 'fake',
        }),
      },
    );
  }

  it('links the confirmed transfer and payment to the staff member once', async () => {
    const payment = await fixture.create(
      createPaymentRequest({ amount: 7654321 }),
    );
    const { transactionId } = await fixture.receive(
      fixture.transfer(payment, { content: 'private-transfer-note' }),
    );

    expect((await reconcile(transactionId, payment.paymentId)).status).toBe(
      200,
    );
    expect((await reconcile(transactionId, payment.paymentId)).status).toBe(
      409,
    );
    await waitForKafka(
      async () => !(await fixture.pendingAudit()).length,
      20000,
    );

    const transfers = await history.events(transactionId);
    expect(transfers).toHaveLength(2);
    const reconciliation = transfers.find(
      (event) => event.action === 'transaction.reconcile',
    );
    expect(reconciliation).toMatchObject({
      actor: { type: 'staff', userId },
      target: { type: 'transaction', id: transactionId },
      changes: {
        details: {
          fields: [
            {
              name: 'status',
              before: 'RECONCILIATION_REQUIRED',
              after: 'RECONCILED',
            },
            { name: 'reason', after: 'MISSING_CODE' },
            { name: 'resolution', after: 'CONFIRMED' },
            { name: 'paymentId', after: payment.paymentId },
          ],
        },
      },
    });

    const events = await history.events(reconciliation?.processId ?? '');
    expect(events).toHaveLength(2);
    expect(events).toContainEqual(
      expect.objectContaining({
        action: 'payment.succeed',
        actor: expect.objectContaining({ type: 'staff', userId }),
        target: expect.objectContaining({ id: payment.paymentId }),
      }),
    );
    expect(JSON.stringify(events)).not.toMatch(
      /private-|7654321|MOCK|0000000000|accountNumber|bankCode|amount/,
    );
  }, 30000);

  it('rolls back a failed resolution and records only the successful retry', async () => {
    const payment = await fixture.create(createPaymentRequest());
    const { transactionId } = await fixture.receive(
      fixture.transfer(payment, { amount: 123 }),
    );
    await waitForKafka(
      async () => !(await fixture.pendingAudit()).length,
      20000,
    );
    await fixture.rejectAuditWrites(true);

    try {
      expect((await reconcile(transactionId)).status).toBe(500);
      expect(await fixture.pendingAudit()).toEqual([]);
    } finally {
      await fixture.rejectAuditWrites(false);
    }

    expect((await reconcile(transactionId)).status).toBe(200);
    await waitForKafka(
      async () => !(await fixture.pendingAudit()).length,
      20000,
    );

    const events = await history.events(transactionId);

    expect(events).toHaveLength(2);
    expect(
      events.find((event) => event.action === 'transaction.reconcile'),
    ).toMatchObject({
      actor: { type: 'staff', userId },
      changes: {
        details: {
          fields: [
            {
              name: 'status',
              before: 'RECONCILIATION_REQUIRED',
              after: 'RECONCILED',
            },
            { name: 'reason', after: 'UNDERPAID' },
            { name: 'resolution', after: 'RESOLVED' },
          ],
        },
      },
    });
    expect(JSON.stringify(events)).not.toContain('private-reconciliation-note');
    await expect(fixture.get(payment.paymentId)).resolves.toEqual(payment);
  }, 30000);
});
