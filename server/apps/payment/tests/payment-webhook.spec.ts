import { createHmac, randomUUID } from 'node:crypto';

import type { ListTransactionsResponse } from '@common/interfaces/grpc/payment/v1/payment';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

describePayment('SePay webhook over HTTP and Payment gRPC', () => {
  const secret = randomUUID();
  const kafka = new PaymentKafkaFixture();
  const payment = new PaymentFixture(
    {
      PAYMENT_MODE: 'test',
      PAYMENT_TEST_BANK_CODE: 'Vietcombank',
      PAYMENT_TEST_ACCOUNT_NUMBER: '0012345678',
      PAYMENT_TEST_ACCOUNT_NAME: 'TAI KHOAN THU',
      PAYMENT_TEST_WEBHOOK_SECRET: secret,
      PAYMENT_TEST_API_TOKEN: randomUUID(),
    },
    kafka,
  );
  const http = new PaymentHttpFixture();

  beforeAll(async () => {
    await kafka.observe(['succeeded', 'reconciliationRequired']);
    await payment.start();
    await http.start(payment);
  }, 30_000);

  afterAll(async () => {
    await http.close();
    await payment.close();
    await kafka.close();
  }, 20_000);

  function webhook(content: string, fields: Record<string, unknown> = {}) {
    const transactionDate = new Date(Date.now() + 7 * 3600_000)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');

    return JSON.stringify(
      {
        id: 1234,
        gateway: 'Vietcombank',
        accountNumber: '0012345678',
        transactionDate,
        transferType: 'in',
        transferAmount: 3_000_000,
        content,
        code: null,
        referenceCode: 'SB1234',
        description: 'Đặt cọc',
        ...fields,
      },
      null,
      2,
    );
  }

  function sign(
    body: string,
    timestamp = String(Math.floor(Date.now() / 1000)),
  ) {
    const digest = createHmac('sha256', secret)
      .update(timestamp + '.' + body)
      .digest('hex');

    return {
      'X-SePay-Timestamp': timestamp,
      'X-SePay-Signature': 'sha256=' + digest,
    };
  }

  function post(body: string, headers: Record<string, string> = sign(body)) {
    return fetch(http.base + '/payments/webhooks/sepay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body,
    });
  }

  it('settles once when a manual confirmation races a signed webhook for another transfer', async () => {
    const request = createPaymentRequest();
    const { paymentId, paymentCode } = await payment.create(request);
    const missing = webhook('Đặt cọc', { id: 7001, referenceCode: 'SB7001' });
    const exact = webhook(paymentCode, { id: 7002, referenceCode: 'SB7002' });
    const url = http.base + '/payments/transactions';

    async function receipts() {
      const response = await fetch(url, {
        headers: { Authorization: 'Bearer ' + http.token(['payment.read']) },
      });

      expect(response.status).toBe(200);

      const { data } = (await response.json()) as {
        data: ListTransactionsResponse;
      };

      return data.transactions.filter(
        ({ referenceCode }) =>
          referenceCode === 'SB7001' || referenceCode === 'SB7002',
      );
    }

    expect((await post(missing)).status).toBe(200);

    const [manual] = await receipts();
    const [confirmation, notification] = await Promise.all([
      fetch(url + '/' + manual.transactionId + '/confirm', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + http.token(['payment.reconcile']),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ paymentId, reason: 'Đã kiểm tra sao kê' }),
      }),
      post(exact),
    ]);

    expect([200, 409]).toContain(confirmation.status);
    expect(notification.status).toBe(200);
    expect((await post(exact)).status).toBe(200);
    await expect(payment.get(paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });

    const transfers = await receipts();
    const manualWon = confirmation.status === 200;
    const paid = transfers.find(
      ({ status }) => status === (manualWon ? 'RECONCILED' : 'MATCHED'),
    );
    const pending = transfers.find(
      ({ status }) => status === 'RECONCILIATION_REQUIRED',
    );

    expect(transfers).toHaveLength(2);
    expect(paid).toMatchObject({
      paymentId,
      referenceCode: manualWon ? 'SB7001' : 'SB7002',
    });
    expect(pending).toMatchObject({
      referenceCode: manualWon ? 'SB7002' : 'SB7001',
      reason: manualWon ? 'ALREADY_PAID' : 'MISSING_CODE',
    });

    const successes = () =>
      kafka.messages.filter(({ key }) => key === paymentId);

    await waitForKafka(
      () =>
        successes().length > 0 &&
        kafka.messages.some(
          ({ key, topic }) =>
            key === pending?.transactionId &&
            topic === kafka.topic('reconciliation-required'),
        ),
    );
    expect(successes()).toMatchObject([
      {
        topic: kafka.topic('succeeded'),
        payload: {
          paymentId,
          collectionId: request.collectionId,
          transactionId: paid?.transactionId,
          statusVersion: 2,
        },
      },
    ]);
  }, 20_000);

  it('acknowledges concurrent deliveries and publishes one success for the original signed bytes', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const body = webhook(deposit.paymentCode);
    const responses = await Promise.all([post(body), post(body)]);

    for (const response of responses) {
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ success: true });
    }

    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      amount: 3_000_000,
      status: 'SUCCEEDED',
    });

    const successes = () =>
      kafka.messages.filter((message) => message.key === deposit.paymentId);

    await waitForKafka(() => successes().length > 0);

    expect(successes()).toEqual([
      expect.objectContaining({
        key: deposit.paymentId,
        topic: kafka.topic('succeeded'),
        payload: expect.objectContaining({
          paymentId: deposit.paymentId,
          amount: 3_000_000,
          status: 'SUCCEEDED',
        }),
      }),
    ]);
  }, 20_000);

  it('rejects missing, invalid, tampered or expired signatures before accepting an authentic retry', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const body = webhook(deposit.paymentCode, { id: 2001 });
    const now = Math.floor(Date.now() / 1000);

    for (const headers of [
      {},
      { ...sign(body), 'X-SePay-Signature': 'sha256=00' },
      sign(body + ' '),
      sign(body, String(now - 301)),
      sign(body, String(now + 360)),
    ]) {
      expect((await post(body, headers)).status).toBe(401);
    }

    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);
    expect((await post(body)).status).toBe(200);
    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
  });

  it('ignores outgoing transfers and transfers to other bank accounts', async () => {
    const deposit = await payment.create(createPaymentRequest());

    for (const fields of [
      { id: 3001, transferType: 'out' },
      { id: 3002, accountNumber: '0012345679' },
      { id: 3003, gateway: 'MBBank' },
    ]) {
      const response = await post(webhook(deposit.paymentCode, fields));

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ success: true });
    }

    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);
  });

  it('keeps distinct transaction IDs beyond the safe integer range even when one transfer has no code', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const unassigned = webhook('Khách chuyển tiền', {
      referenceCode: 'SB4001',
    }).replace('"id": 1234', '"id": 9007199254740992');
    const assigned = webhook(deposit.paymentCode, {
      referenceCode: 'SB4002',
    }).replace('"id": 1234', '"id": 9007199254740993');

    expect((await post(unassigned)).status).toBe(200);
    expect(
      (await post(unassigned.replace('Khách chuyển tiền', deposit.paymentCode)))
        .status,
    ).toBe(200);
    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);
    expect((await post(assigned)).status).toBe(200);
    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
  });

  it('rejects malformed notifications after authenticating the body and does not consume their ID', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const body = webhook(deposit.paymentCode, { id: 5001 });

    expect((await post('{', sign(body))).status).toBe(401);
    expect((await post('{')).status).toBe(400);

    for (const fields of [
      { id: null },
      { transactionDate: '2026-02-30 09:15:00' },
      { transferAmount: 3.14 },
      { transferType: 'invalid' },
      { code: [] },
    ]) {
      expect(
        (await post(webhook(deposit.paymentCode, { id: 5001, ...fields })))
          .status,
      ).toBe(400);
    }

    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);
    expect((await post(body)).status).toBe(200);
    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
  });

  it('compares bank time in UTC+7 and explicit UTC time with expiry independently of signing time', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const expiry = Date.parse(deposit.expiresAt);
    const late = new Date(expiry + 7 * 3600_000 + 1000)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');
    const onTime = new Date(expiry).toISOString();

    const lateTransfer = webhook(deposit.paymentCode, {
      id: 6001,
      transactionDate: late,
    });
    const onTimeTransfer = webhook(deposit.paymentCode, {
      id: 6002,
      transactionDate: onTime,
    });

    expect((await post(lateTransfer)).status).toBe(200);
    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);

    expect((await post(onTimeTransfer)).status).toBe(200);
    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
  });
});
