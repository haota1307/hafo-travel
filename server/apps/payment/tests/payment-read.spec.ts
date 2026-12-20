import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';

describePayment('Payment lookup over HTTP', () => {
  let payment: PaymentFixture;
  let http: PaymentHttpFixture;

  beforeEach(async () => {
    payment = new PaymentFixture();
    http = new PaymentHttpFixture();

    await payment.start();
    await http.start(payment);
  });

  afterEach(async () => {
    await http.close();
    await payment.close();
  });

  function get(path: string, token = http.readerToken()) {
    const suffix = path.startsWith('?') ? path : '/' + path;

    return fetch(http.base + '/payments' + suffix, {
      headers: { Authorization: 'Bearer ' + token },
    });
  }

  async function read(path: string) {
    const response = await get(path);

    expect(response.status).toBe(200);

    const { data } = (await response.json()) as { data: unknown };

    return data;
  }

  it('requires both page access and payment read permission on every direct lookup', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const matched = await payment.receive(payment.transfer(deposit));
    const paths = [
      '?page=1',
      deposit.paymentId,
      deposit.paymentId + '/activity',
      deposit.paymentId + '/qr',
      'transactions?status=RECONCILIATION_REQUIRED',
      'transactions/' + matched.transactionId,
    ];

    for (const permission of ['UI:dashboard/payments', 'payment.read']) {
      const token = http.token([permission]);

      for (const path of paths) {
        expect((await get(path, token)).status).toBe(403);
      }
    }
  });

  it('keeps requests and receipts independent and hides related receipts without transaction access', async () => {
    const request = await payment.create(createPaymentRequest());
    const receipt = await payment.receive(payment.transfer(request));
    const requests = http.token(['UI:dashboard/payments', 'payment.read']);
    const receipts = http.token(['UI:dashboard/transactions', 'payment.read']);

    expect((await get('?page=1', requests)).status).toBe(200);
    expect((await get('transactions', requests)).status).toBe(403);
    expect(
      (await get('transactions/' + receipt.transactionId, requests)).status,
    ).toBe(403);
    expect((await get('transactions', receipts)).status).toBe(200);
    expect((await get(request.paymentId, receipts)).status).toBe(403);
    expect((await get('?page=1', receipts)).status).toBe(403);
    const activity = await get(request.paymentId + '/activity', requests);
    expect(await activity.json()).toMatchObject({ data: { transactions: [] } });
  });

  it('pages individual payment requests newest first, including multiple requests for one booking', async () => {
    expect((await get('?limit=101')).status).toBe(400);
    await expect(read('?page=1')).resolves.toEqual({ payments: [], total: 0 });

    const deposit = await payment.create(createPaymentRequest());
    const balance = await payment.create(
      createPaymentRequest({
        referenceId: deposit.referenceId,
        amount: 7_000_000,
        description: 'Phần còn lại',
      }),
    );

    await expect(read('?limit=1')).resolves.toMatchObject({
      total: 2,
      payments: [
        {
          paymentCode: balance.paymentCode,
          amount: 7_000_000,
          createdAt: expect.any(String),
        },
      ],
    });
    await expect(read('?limit=1&page=2')).resolves.toMatchObject({
      total: 2,
      payments: [{ paymentId: deposit.paymentId, amount: 3_000_000 }],
    });
  });

  it('lets a reader look up a payment', async () => {
    const deposit = await payment.create(createPaymentRequest());

    await expect(read(deposit.paymentId)).resolves.toEqual(deposit);
  });

  it('shows the matched transfer with bank time and amount without changing the payment', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const transfer = payment.transfer(deposit, { referenceCode: 'SB1234' });
    const { transactionId } = await payment.receive(transfer);
    const path = 'transactions/' + transactionId;

    await expect(read(path)).resolves.toEqual({
      ...transfer,
      transactionId,
      provider: 'mock',
      method: 'transfer',
      paymentId: deposit.paymentId,
      paymentCode: deposit.paymentCode,
      referenceId: deposit.referenceId,
      currency: 'VND',
      status: 'MATCHED',
    });
    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
  });

  it('pages receipts by bank time and only links a confirmed match', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const matched = await payment.receive(payment.transfer(deposit));
    const unknown = await payment.receive(
      payment.transfer(deposit, {
        content: 'Chuyển khoản',
        occurredAt: new Date(Date.now() - 60_000).toISOString(),
        amount: 2_000_000,
      }),
    );

    await expect(read('transactions?limit=1')).resolves.toMatchObject({
      total: 2,
      transactions: [
        {
          ...matched,
          paymentCode: deposit.paymentCode,
          referenceId: deposit.referenceId,
          amount: 3_000_000,
        },
      ],
    });

    const second = await read('transactions?limit=1&page=2');

    expect(second).toMatchObject({
      total: 2,
      transactions: [{ ...unknown, amount: 2_000_000 }],
    });
    expect(second).not.toHaveProperty('transactions.0.referenceId');
    expect(second).not.toHaveProperty('transactions.0.paymentCode');
  });

  it.each([
    { amount: 2_000_000, reason: 'UNDERPAID' },
    { amount: 6_000_000, reason: 'OVERPAID' },
  ])(
    'keeps the $amount transfer in review after receiving the exact amount',
    async ({ amount, reason }) => {
      const deposit = await payment.create(
        createPaymentRequest({ amount: 5_000_000 }),
      );
      const mismatch = payment.transfer(deposit, { amount });
      const unmatched = await payment.receive(mismatch);

      await payment.receive(mismatch);

      const matched = await payment.receive(payment.transfer(deposit));

      await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
        status: 'SUCCEEDED',
      });

      const duplicate = await payment.receive(payment.transfer(deposit));
      const missing = await payment.receive(
        payment.transfer(deposit, { content: 'Đặt cọc' }),
      );
      const queue = 'transactions?status=RECONCILIATION_REQUIRED';

      expect((await get(queue + '&limit=101')).status).toBe(400);
      await expect(read(queue + '&limit=1&page=2')).resolves.toEqual({
        total: 3,
        transactions: [
          expect.objectContaining({ status: 'RECONCILIATION_REQUIRED' }),
        ],
      });
      await expect(read('transactions')).resolves.toMatchObject({
        total: 4,
        transactions: expect.arrayContaining([
          expect.objectContaining({ ...matched, status: 'MATCHED' }),
        ]),
      });

      const pending = {
        ...unmatched,
        ...mismatch,
        status: 'RECONCILIATION_REQUIRED',
        reason,
        candidatePaymentId: deposit.paymentId,
        provider: 'mock',
        method: 'transfer',
        currency: 'VND',
      };
      const before = await read(queue);

      expect(before).toEqual({
        total: 3,
        transactions: expect.arrayContaining([
          pending,
          expect.objectContaining({
            ...duplicate,
            candidatePaymentId: deposit.paymentId,
            reason: 'ALREADY_PAID',
          }),
          expect.objectContaining({ ...missing, reason: 'MISSING_CODE' }),
        ]),
      });
      await expect(
        read('transactions/' + unmatched.transactionId),
      ).resolves.toEqual(pending);
      await expect(
        read('transactions/' + missing.transactionId),
      ).resolves.not.toHaveProperty('paymentId');
      await expect(read(queue)).resolves.toEqual(before);
      await expect(read(deposit.paymentId)).resolves.toMatchObject({
        status: 'SUCCEEDED',
      });
    },
  );
});
