import { randomUUID } from 'node:crypto';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

describePayment('Late payment notifications', () => {
  const kafka = new PaymentKafkaFixture();
  const fixture = new PaymentFixture({}, kafka);

  beforeAll(async () => {
    await kafka.observe([
      'expired',
      'succeeded',
      'cancelled',
      'reconciliationRequired',
    ]);
    await fixture.start();
  }, 30_000);

  afterAll(async () => {
    await fixture.close();
    await kafka.close();
  }, 20_000);

  async function createPastPayment() {
    const request = createPaymentRequest({ expiresInMinutes: 20 });
    const start = Date.now() - 21 * 60_000;

    jest.useFakeTimers({
      now: start,
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });

    try {
      const original = await fixture.create(request);
      const transfer = fixture.transfer(original, {
        occurredAt: new Date(start + 19 * 60_000).toISOString(),
      });

      return { request, original, transfer };
    } finally {
      jest.useRealTimers();
    }
  }

  it('publishes a higher version when a minute 19 transfer is reported at minute 21 after expiry', async () => {
    const { original, transfer } = await createPastPayment();
    const { paymentId } = original;

    await expect(fixture.get(paymentId)).resolves.toMatchObject({
      status: 'EXPIRED',
    });
    await waitForKafka(() =>
      kafka.messages.some(({ key }) => key === paymentId),
    );

    const { transactionId } = await fixture.receive(transfer);

    await expect(fixture.get(paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    await waitForKafka(
      () => kafka.messages.filter(({ key }) => key === paymentId).length >= 2,
    );

    expect(kafka.messages.filter(({ key }) => key === paymentId)).toMatchObject(
      [
        {
          topic: kafka.topic('expired'),
          payload: { paymentId, statusVersion: 2 },
        },
        {
          topic: kafka.topic('succeeded'),
          payload: { paymentId, transactionId, statusVersion: 3 },
        },
      ],
    );
  }, 20_000);

  it('cancels a pending replacement and sends its subsequent transfer for reconciliation', async () => {
    const { request, original, transfer } = await createPastPayment();
    const replacement = await fixture.create({
      ...request,
      idempotencyKey: randomUUID(),
    });
    const processId = randomUUID();
    const { transactionId } = await fixture.receive(transfer, processId);
    const changes = (await fixture.pendingAudit()).filter(
      (event) => event.processId === processId,
    );

    expect(changes).toHaveLength(3);
    expect(changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'transaction.receive',
          target: { type: 'transaction', id: transactionId },
        }),
        expect.objectContaining({
          action: 'payment.succeed',
          target: expect.objectContaining({ code: original.paymentCode }),
          changes: {
            details: {
              fields: [
                { name: 'status', before: 'EXPIRED', after: 'SUCCEEDED' },
              ],
            },
          },
        }),
        expect.objectContaining({
          action: 'payment.cancel',
          target: expect.objectContaining({ code: replacement.paymentCode }),
        }),
      ]),
    );

    await expect(fixture.get(original.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    await expect(fixture.get(replacement.paymentId)).resolves.toMatchObject({
      status: 'CANCELLED',
    });

    const extra = await fixture.receive(fixture.transfer(replacement));
    const expected = [
      {
        key: original.paymentId,
        topic: kafka.topic('succeeded'),
        payload: expect.objectContaining({
          paymentId: original.paymentId,
          transactionId,
          statusVersion: 3,
        }),
      },
      {
        key: replacement.paymentId,
        topic: kafka.topic('cancelled'),
        payload: expect.objectContaining({
          paymentId: replacement.paymentId,
          reason: 'COLLECTION_PAID',
          statusVersion: 2,
        }),
      },
      {
        key: extra.transactionId,
        topic: kafka.topic('reconciliation-required'),
        payload: expect.objectContaining({
          paymentId: replacement.paymentId,
          reason: 'CANCELLED',
        }),
      },
    ];

    await waitForKafka(() =>
      expected.every(({ key, topic }) =>
        kafka.messages.some(
          (message) => message.key === key && message.topic === topic,
        ),
      ),
    );
    expect(kafka.messages).toEqual(
      expect.arrayContaining(
        expected.map((event) => expect.objectContaining(event)),
      ),
    );
  }, 20_000);

  it('retains the successful replacement when the old transfer is discovered later', async () => {
    const { request, original, transfer } = await createPastPayment();
    const replacement = await fixture.create({
      ...request,
      idempotencyKey: randomUUID(),
    });

    await fixture.receive(fixture.transfer(replacement));
    const { transactionId } = await fixture.receive(transfer);

    await expect(fixture.get(original.paymentId)).resolves.toMatchObject({
      status: 'EXPIRED',
    });
    await expect(fixture.get(replacement.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    await waitForKafka(() =>
      kafka.messages.some(({ key }) => key === transactionId),
    );

    expect(
      kafka.messages.find(({ key }) => key === transactionId),
    ).toMatchObject({
      topic: kafka.topic('reconciliation-required'),
      payload: { paymentId: original.paymentId, reason: 'ALREADY_PAID' },
    });
  }, 20_000);

  it('records both simultaneous transfers and settles the collection only once', async () => {
    const { request, original, transfer } = await createPastPayment();
    const replacement = await fixture.create({
      ...request,
      idempotencyKey: randomUUID(),
    });

    const receipts = await Promise.all([
      fixture.receive(transfer),
      fixture.receive(fixture.transfer(replacement)),
    ]);

    expect(receipts[0].transactionId).not.toBe(receipts[1].transactionId);

    const payments = await Promise.all([
      fixture.get(original.paymentId),
      fixture.get(replacement.paymentId),
    ]);
    const winner = payments.findIndex(({ status }) => status === 'SUCCEEDED');

    expect(winner).toBeGreaterThanOrEqual(0);

    const other = 1 - winner;

    expect(payments[other].status).toBe(other === 0 ? 'EXPIRED' : 'CANCELLED');

    await waitForKafka(
      () =>
        kafka.messages.some(
          ({ key }) => key === receipts[other].transactionId,
        ) &&
        kafka.messages.some(
          ({ key, topic }) =>
            key === payments[winner].paymentId &&
            topic === kafka.topic('succeeded'),
        ),
    );

    expect(
      kafka.messages.find(({ key }) => key === receipts[other].transactionId),
    ).toMatchObject({
      topic: kafka.topic('reconciliation-required'),
      payload: {
        paymentId: payments[other].paymentId,
        transactionId: receipts[other].transactionId,
      },
    });
    expect(
      kafka.messages.filter(
        ({ topic, key }) =>
          topic === kafka.topic('succeeded') &&
          payments.some(({ paymentId }) => paymentId === key),
      ),
    ).toMatchObject([
      {
        payload: {
          paymentId: payments[winner].paymentId,
          transactionId: receipts[winner].transactionId,
        },
      },
    ]);
  }, 20_000);

  it('expires a replacement whose deadline passed before confirmation of the old payment', async () => {
    const { request, original, transfer } = await createPastPayment();
    const replacement = await fixture.create({
      ...request,
      idempotencyKey: randomUUID(),
    });
    const now = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse(replacement.expiresAt) + 1);

    try {
      await fixture.receive(transfer);
    } finally {
      now.mockRestore();
    }

    await expect(fixture.get(original.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    await expect(fixture.get(replacement.paymentId)).resolves.toMatchObject({
      status: 'EXPIRED',
    });
  });
});
