import { randomUUID } from 'node:crypto';

import { Metadata } from '@grpc/grpc-js';
import { firstValueFrom } from 'rxjs';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { PROCESS_ID_METADATA } from '@common/utils/rpc.util';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

function setPaymentTime(now: string) {
  jest.useFakeTimers({
    now: new Date(now),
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
}

describePayment('Payment expiry', () => {
  const fixture = new PaymentFixture();

  beforeAll(() => fixture.start(), 20_000);
  afterAll(() => fixture.close(), 20_000);
  afterEach(() => {
    jest.useRealTimers();
  });

  it('expires only the due request when reading the payment', async () => {
    setPaymentTime('2026-01-05T10:00:00+07:00');
    const deposit = await fixture.create(createPaymentRequest());
    const balance = await fixture.create(
      createPaymentRequest({ expiresInMinutes: 20 }),
    );

    jest.setSystemTime(new Date('2026-01-05T03:15:01Z'));

    await expect(fixture.get(deposit.paymentId)).resolves.toEqual({
      ...deposit,
      status: 'EXPIRED',
    });
    await expect(fixture.get(balance.paymentId)).resolves.toEqual(balance);
    await fixture.get(deposit.paymentId);

    expect(
      (await fixture.pendingAudit()).filter(
        ({ target, action }) =>
          target?.id === deposit.paymentId && action === 'payment.expire',
      ),
    ).toMatchObject([
      {
        actor: { type: 'system' },
        occurredAt: '2026-01-05T03:15:01.000Z',
        changes: {
          details: {
            fields: [{ name: 'status', before: 'PENDING', after: 'EXPIRED' }],
          },
        },
      },
    ]);

    jest.setSystemTime(new Date('2026-01-05T03:20:01Z'));

    await expect(fixture.get(balance.paymentId)).resolves.toEqual({
      ...balance,
      status: 'EXPIRED',
    });
  });

  it.each(['2026-01-05T03:14:59Z', '2026-01-05T03:15:00Z'])(
    'accepts a transfer at %s for a 10:15 UTC+7 deadline and preserves success after expiry',
    async (occurredAt) => {
      setPaymentTime('2026-01-05T10:00:00+07:00');
      const payment = await fixture.create(createPaymentRequest());

      expect(payment.expiresAt).toBe('2026-01-05T03:15:00.000Z');
      await fixture.receive(fixture.transfer(payment, { occurredAt }));

      jest.setSystemTime(new Date('2026-01-05T03:15:01Z'));

      await expect(fixture.get(payment.paymentId)).resolves.toEqual({
        ...payment,
        status: 'SUCCEEDED',
      });
    },
  );

  it('keeps the initial key and issues one new code for concurrent retries with new keys', async () => {
    setPaymentTime('2026-01-05T10:00:00+07:00');
    const request = createPaymentRequest();
    const initial = await fixture.create(request);

    jest.setSystemTime(new Date('2026-01-05T03:15:01Z'));

    const [replacement, concurrent] = await Promise.all([
      fixture.create({ ...request, idempotencyKey: randomUUID() }),
      fixture.create({ ...request, idempotencyKey: randomUUID() }),
    ]);

    expect(replacement.paymentId).not.toBe(initial.paymentId);
    expect(replacement.paymentCode).not.toBe(initial.paymentCode);
    expect(replacement.status).toBe('PENDING');
    expect(concurrent).toEqual(replacement);
    await expect(fixture.create(request)).resolves.toEqual({
      ...initial,
      status: 'EXPIRED',
    });
  });

  it('returns the expired original when the first operation after expiry reuses its key', async () => {
    setPaymentTime('2026-01-05T10:00:00+07:00');
    const request = createPaymentRequest();
    const initial = await fixture.create(request);

    jest.setSystemTime(new Date('2026-01-05T03:15:01Z'));

    await expect(fixture.create(request)).resolves.toEqual({
      ...initial,
      status: 'EXPIRED',
    });
  });
});

describePayment('Payment expiry events', () => {
  const kafka = new PaymentKafkaFixture();
  const fixture = new PaymentFixture({}, kafka);

  beforeAll(async () => {
    await kafka.observe(['expired', 'reconciliationRequired']);
    await fixture.start();
  }, 30_000);

  afterAll(async () => {
    await fixture.close();
    await kafka.close();
  }, 20_000);

  afterEach(() => {
    jest.useRealTimers();
  });

  it('keeps the process ID of the read that expires a payment', async () => {
    const processId = randomUUID();
    const metadata = new Metadata();

    metadata.set(PROCESS_ID_METADATA, processId);
    const { paymentId } = await fixture.create(createPaymentRequest());

    setPaymentTime(new Date(Date.now() + 16 * 60_000).toISOString());
    await firstValueFrom(fixture.rpc.getPayment({ paymentId }, metadata));
    jest.useRealTimers();

    await waitForKafka(() =>
      kafka.messages.some(({ key }) => key === paymentId),
    );

    expect(kafka.messages.find(({ key }) => key === paymentId)).toMatchObject({
      topic: kafka.topic('expired'),
      metadata: { processId },
    });
  }, 20_000);

  it('publishes expiry for an unattended payment without another request', async () => {
    setPaymentTime(new Date(Date.now() - 16 * 60_000).toISOString());
    const payment = await fixture.create(createPaymentRequest());

    jest.useRealTimers();

    await waitForKafka(() =>
      kafka.messages.some(({ key }) => key === payment.paymentId),
    );

    expect(
      kafka.messages.filter(({ key }) => key === payment.paymentId),
    ).toEqual([
      expect.objectContaining({
        topic: kafka.topic('expired'),
        metadata: expect.objectContaining({ version: 1 }),
        payload: {
          paymentId: payment.paymentId,
          referenceId: payment.referenceId,
          collectionId: payment.collectionId,
          amount: 3_000_000,
          currency: 'VND',
          status: 'EXPIRED',
          statusVersion: 2,
        },
      }),
    ]);
    expect(
      (await fixture.pendingAudit()).filter(
        ({ target, action }) =>
          target?.id === payment.paymentId && action === 'payment.expire',
      ),
    ).toMatchObject([
      {
        actor: { type: 'system' },
        processId: kafka.messages.find(({ key }) => key === payment.paymentId)
          ?.metadata.processId,
      },
    ]);

    await expect(fixture.get(payment.paymentId)).resolves.toEqual({
      ...payment,
      status: 'EXPIRED',
    });
  }, 20_000);

  it('reports 03:15:01 UTC against the expired code without matching the new request', async () => {
    setPaymentTime('2026-01-05T10:00:00+07:00');
    const request = createPaymentRequest();
    const original = await fixture.create(request);

    jest.setSystemTime(new Date('2026-01-05T03:15:02Z'));

    const replacement = await fixture.create({
      ...request,
      idempotencyKey: randomUUID(),
    });
    const receipt = await fixture.receive(
      fixture.transfer(original, { occurredAt: '2026-01-05T03:15:01Z' }),
    );

    await expect(fixture.get(replacement.paymentId)).resolves.toEqual(
      replacement,
    );
    await expect(fixture.get(original.paymentId)).resolves.toMatchObject({
      status: 'EXPIRED',
    });
    jest.useRealTimers();

    await waitForKafka(() =>
      kafka.messages.some(({ key }) => key === receipt.transactionId),
    );

    expect(kafka.messages).toContainEqual(
      expect.objectContaining({
        key: receipt.transactionId,
        topic: kafka.topic('reconciliation-required'),
        payload: expect.objectContaining({
          paymentId: original.paymentId,
          reason: 'EXPIRED',
        }),
      }),
    );
  }, 20_000);
});
