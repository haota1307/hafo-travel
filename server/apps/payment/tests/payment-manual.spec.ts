import { randomBytes, randomUUID } from 'node:crypto';

import { firstValueFrom } from 'rxjs';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

describePayment('Manual reconciliation over HTTP', () => {
  const kafka = new PaymentKafkaFixture();
  const fixture = new PaymentFixture({}, kafka);
  const http = new PaymentHttpFixture();
  const actorUserId = randomBytes(12).toString('hex');

  beforeAll(async () => {
    await kafka.observe([
      'succeeded',
      'reconciliationRequired',
      'reconciled',
      'cancelled',
      'expired',
    ]);
    await fixture.start();
    await http.start(fixture);
  }, 30_000);

  afterAll(async () => {
    await http.close();
    await fixture.close();
    await kafka.close();
  }, 20_000);

  function post(path: string, body: object, permission = 'payment.reconcile') {
    return fetch(http.base + '/payments/transactions/' + path, {
      method: 'POST',
      headers: {
        Authorization:
          'Bearer ' + http.transactionToken(permission, actorUserId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  }

  async function read(path: string) {
    const response = await fetch(http.base + '/payments/transactions' + path, {
      headers: { Authorization: 'Bearer ' + http.readerToken() },
    });

    expect(response.status).toBe(200);

    const { data } = (await response.json()) as { data: unknown };

    return data;
  }

  it('records who resolved a receipt without confirming a payment and removes it from the queue', async () => {
    const deposit = await fixture.create(createPaymentRequest());
    const { transactionId } = await fixture.receive(
      fixture.transfer(deposit, { amount: 123 }),
    );
    const path = transactionId + '/resolve';
    const reason = 'Khách đã nhận lại tiền';

    expect((await post(path, { reason }, 'payment.read')).status).toBe(403);
    expect((await post(path, { reason: '  ' })).status).toBe(400);
    expect((await post(path, { reason, actorUserId: 'fake' })).status).toBe(
      200,
    );
    await expect(read('/' + transactionId)).resolves.toMatchObject({
      status: 'RECONCILED',
      reason: 'UNDERPAID',
      reconciliation: {
        action: 'RESOLVED',
        actorUserId,
        reason,
        performedAt: expect.any(String),
      },
    });
    await expect(read('?status=RECONCILIATION_REQUIRED')).resolves.toEqual({
      transactions: [],
      total: 0,
    });
    await expect(fixture.get(deposit.paymentId)).resolves.toEqual(deposit);

    await waitForKafka(() => kafka.messages.length >= 2);

    expect(kafka.messages).toContainEqual(
      expect.objectContaining({
        key: transactionId,
        topic: kafka.topic('reconciled'),
        payload: { transactionId, action: 'RESOLVED' },
      }),
    );
    expect(
      kafka.messages.some(({ topic }) => topic === kafka.topic('succeeded')),
    ).toBe(false);
  }, 20_000);

  it('confirms a real transfer with a wrong code and publishes both decisions', async () => {
    const deposit = await fixture.create(createPaymentRequest());
    const { paymentId } = deposit;
    const { transactionId } = await fixture.receive(
      fixture.transfer(deposit, { content: 'DH12345' }),
    );
    const path = transactionId + '/confirm';
    const reason = 'Đã kiểm tra sao kê';

    expect(
      (await post(path, { paymentId, reason }, 'payment.read')).status,
    ).toBe(403);
    expect((await post(path, { paymentId })).status).toBe(400);
    expect((await post(path, { paymentId, reason })).status).toBe(200);

    await expect(read('/' + transactionId)).resolves.toMatchObject({
      status: 'RECONCILED',
      paymentId,
      reconciliation: {
        action: 'CONFIRMED',
        actorUserId,
        reason,
        performedAt: expect.any(String),
      },
    });
    await expect(fixture.get(paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });

    await waitForKafka(
      () =>
        kafka.messages.some(
          (m) => m.topic === kafka.topic('succeeded') && m.key === paymentId,
        ) &&
        kafka.messages.some(
          (m) =>
            m.topic === kafka.topic('reconciled') && m.key === transactionId,
        ),
    );

    expect(kafka.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          topic: kafka.topic('succeeded'),
          payload: expect.objectContaining({
            paymentId,
            transactionId,
            statusVersion: 2,
          }),
        }),
        expect.objectContaining({
          topic: kafka.topic('reconciled'),
          payload: { transactionId, paymentId, action: 'CONFIRMED' },
        }),
      ]),
    );
  }, 20_000);

  it('rejects missing receipts, used money, mismatches and closed payment requests', async () => {
    const deposit = await fixture.create(createPaymentRequest());
    const { transactionId } = await fixture.receive(
      fixture.transfer(deposit, { content: '' }),
    );
    const wrong = await fixture.create(createPaymentRequest({ amount: 1 }));
    const cancelled = await fixture.create(createPaymentRequest());
    const paid = await fixture.create(createPaymentRequest());
    const used = await fixture.receive(fixture.transfer(paid));
    const reason = 'Đã đối chiếu';

    await firstValueFrom(
      fixture.rpc.cancelPayment({ paymentId: cancelled.paymentId }),
    );

    const confirm = (id: string, paymentId: string) =>
      post(id + '/confirm', { paymentId, reason });

    expect((await confirm(randomUUID(), deposit.paymentId)).status).toBe(404);
    expect((await confirm(used.transactionId, deposit.paymentId)).status).toBe(
      409,
    );

    for (const target of [wrong, cancelled, paid]) {
      expect((await confirm(transactionId, target.paymentId)).status).toBe(409);
    }

    const now = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse(deposit.expiresAt) + 1);

    try {
      expect((await confirm(transactionId, deposit.paymentId)).status).toBe(
        409,
      );
    } finally {
      now.mockRestore();
    }

    await expect(read('/' + transactionId)).resolves.toMatchObject({
      status: 'RECONCILIATION_REQUIRED',
    });
    await expect(read('/' + transactionId)).resolves.not.toHaveProperty(
      'reconciliation',
    );
  });

  it('allows only one concurrent confirmation of a receipt across collections', async () => {
    const a = await fixture.create(createPaymentRequest());
    const b = await fixture.create(createPaymentRequest());
    const { transactionId } = await fixture.receive(
      fixture.transfer(a, { content: '' }),
    );
    const reason = 'Đã đối chiếu';

    const results = await Promise.all(
      [a, b].map(({ paymentId }) =>
        post(transactionId + '/confirm', { paymentId, reason }),
      ),
    );

    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);

    const payments = await Promise.all(
      [a, b].map(({ paymentId }) => fixture.get(paymentId)),
    );

    expect(payments.map((payment) => payment.status).sort()).toEqual([
      'PENDING',
      'SUCCEEDED',
    ]);
    expect((await post(transactionId + '/resolve', { reason })).status).toBe(
      409,
    );
  });
});
