import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

describePayment('Transfers requiring reconciliation', () => {
  const kafka = new PaymentKafkaFixture();
  const fixture = new PaymentFixture({}, kafka);

  beforeAll(async () => {
    await kafka.observe(['succeeded', 'reconciliationRequired']);
    await fixture.start();
  }, 30_000);

  beforeEach(() => {
    kafka.messages.length = 0;
  });

  afterAll(async () => {
    await fixture.close();
    await kafka.close();
  }, 20_000);

  it('does not match by amount or by a partial, ambiguous or contradictory code', async () => {
    const payment = await fixture.create(
      createPaymentRequest({ amount: 5_000_000 }),
    );
    const other = await fixture.create(createPaymentRequest());
    const code = payment.paymentCode;
    const unknown = ['DH7K3M9', 'DH4X8NP', 'DH5MW67'].find(
      (value) => value !== code && value !== other.paymentCode,
    );
    const cases = [
      { content: 'Nguyen Van A', reason: 'MISSING_CODE' },
      { content: '', code, reason: 'MISSING_CODE' },
      { content: unknown, reason: 'UNKNOWN_CODE' },
      { content: `${code}X`, code, reason: 'INVALID_CODE' },
      {
        content: `${code} ${other.paymentCode}`,
        code,
        reason: 'AMBIGUOUS_CODE',
      },
      { content: `${code} ${unknown}`, reason: 'AMBIGUOUS_CODE' },
      { content: code, code: other.paymentCode, reason: 'CONFLICTING_CODE' },
    ];
    const expected = [];

    for (const { reason, ...input } of cases) {
      const transfer = fixture.transfer(payment, input);
      const { transactionId } = await fixture.receive(transfer);

      expected.push(
        expect.objectContaining({
          key: transactionId,
          topic: kafka.topic('reconciliation-required'),
          payload: {
            transactionId,
            providerTransactionId: transfer.providerTransactionId,
            reason,
            amount: 5_000_000,
            currency: 'VND',
          },
        }),
      );
    }

    await expect(fixture.get(payment.paymentId)).resolves.toEqual(payment);
    await expect(fixture.get(other.paymentId)).resolves.toEqual(other);
    await waitForKafka(() => kafka.messages.length >= cases.length);

    expect(kafka.messages).toHaveLength(cases.length);
    expect(kafka.messages).toEqual(expect.arrayContaining(expected));
  }, 20_000);

  it('keeps each underpayment and overpayment separate and accepts a subsequent exact transfer', async () => {
    const payment = await fixture.create(
      createPaymentRequest({ amount: 5_000_000 }),
    );
    const expected = [];
    const transfers = [
      { amount: 3_000_000, reason: 'UNDERPAID' },
      { amount: 6_000_000, reason: 'OVERPAID' },
      { amount: 2_500_000, reason: 'UNDERPAID' },
      { amount: 2_500_000, reason: 'UNDERPAID' },
    ];

    for (const { amount, reason } of transfers) {
      const transfer = fixture.transfer(payment, { amount });
      const { transactionId } = await fixture.receive(transfer);

      expected.push(
        expect.objectContaining({
          key: transactionId,
          topic: kafka.topic('reconciliation-required'),
          payload: expect.objectContaining({
            transactionId,
            providerTransactionId: transfer.providerTransactionId,
            paymentId: payment.paymentId,
            amount,
            currency: 'VND',
            reason,
          }),
        }),
      );
    }

    await expect(fixture.get(payment.paymentId)).resolves.toEqual(payment);

    const receipt = await fixture.receive(fixture.transfer(payment));

    await expect(fixture.get(payment.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    await waitForKafka(() => kafka.messages.length >= 5);

    expect(kafka.messages).toHaveLength(5);
    expect(kafka.messages).toEqual(
      expect.arrayContaining([
        ...expected,
        expect.objectContaining({
          topic: kafka.topic('succeeded'),
          payload: expect.objectContaining(receipt),
        }),
      ]),
    );
  }, 20_000);

  it('matches one complete code regardless of case, surrounding words or repetitions', async () => {
    const first = await fixture.create(createPaymentRequest());
    const second = await fixture.create(createPaymentRequest());
    const third = await fixture.create(createPaymentRequest());

    await fixture.receive(
      fixture.transfer(first, { content: first.paymentCode.toLowerCase() }),
    );
    await fixture.receive(
      fixture.transfer(second, {
        content: `Nguyen Van A thanh toan ${second.paymentCode}`,
        code: second.paymentCode.toLowerCase(),
      }),
    );
    await fixture.receive(
      fixture.transfer(third, {
        content: `${third.paymentCode}-${third.paymentCode.toLowerCase()}`,
      }),
    );

    for (const payment of [first, second, third]) {
      await expect(fixture.get(payment.paymentId)).resolves.toMatchObject({
        status: 'SUCCEEDED',
      });
    }

    await waitForKafka(() => kafka.messages.length >= 3);
    expect(kafka.messages.map(({ topic }) => topic)).toEqual(
      Array(3).fill(kafka.topic('succeeded')),
    );
  }, 20_000);

  it('confirms one of two distinct exact transfers and keeps one exception across retries', async () => {
    const payment = await fixture.create(
      createPaymentRequest({ amount: 5_000_000 }),
    );
    const first = fixture.transfer(payment, { referenceCode: 'SHARED' });
    const second = fixture.transfer(payment, {
      referenceCode: 'SHARED',
      occurredAt: first.occurredAt,
    });

    const [a, b] = await Promise.all([
      fixture.receive(first),
      fixture.receive(second),
    ]);

    expect(a.transactionId).not.toBe(b.transactionId);
    await expect(fixture.receive(first)).resolves.toEqual(a);
    await expect(fixture.receive(second)).resolves.toEqual(b);
    await expect(fixture.get(payment.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    await waitForKafka(() => kafka.messages.length >= 2);

    const success = kafka.messages.find(
      ({ topic }) => topic === kafka.topic('succeeded'),
    );
    const exception = kafka.messages.find(
      ({ topic }) => topic === kafka.topic('reconciliation-required'),
    );

    expect(kafka.messages).toHaveLength(2);
    expect(success?.payload).toMatchObject({ paymentId: payment.paymentId });
    expect(exception?.payload).toMatchObject({
      paymentId: payment.paymentId,
      reason: 'ALREADY_PAID',
    });
    expect([success?.payload, exception?.payload]).toEqual(
      expect.arrayContaining([
        expect.objectContaining(a),
        expect.objectContaining(b),
      ]),
    );
  }, 20_000);

  it('reports money received after the deadline against the original request', async () => {
    const payment = await fixture.create(createPaymentRequest());
    const transfer = fixture.transfer(payment, {
      occurredAt: new Date(Date.parse(payment.expiresAt) + 1_000).toISOString(),
    });

    const receipt = await fixture.receive(transfer);

    await waitForKafka(() => kafka.messages.length >= 1);

    expect(kafka.messages).toMatchObject([
      {
        topic: kafka.topic('reconciliation-required'),
        payload: {
          ...receipt,
          paymentId: payment.paymentId,
          reason: 'EXPIRED',
        },
      },
    ]);
  }, 20_000);
});
