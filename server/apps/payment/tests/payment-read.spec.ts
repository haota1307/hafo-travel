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

  function get(path: string, permission = 'payment.read') {
    return fetch(http.base + '/payments/' + path, {
      headers: { Authorization: 'Bearer ' + http.token([permission]) },
    });
  }

  async function read(path: string) {
    const response = await get(path);

    expect(response.status).toBe(200);

    const { data } = (await response.json()) as { data: unknown };

    return data;
  }

  it('lets a reader look up a payment without granting read access to dashboard visitors', async () => {
    const deposit = await payment.create(createPaymentRequest());

    await expect(read(deposit.paymentId)).resolves.toEqual(deposit);

    const forbidden = await get(deposit.paymentId, 'UI:dashboard/payments');

    expect(forbidden.status).toBe(403);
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
      paymentId: deposit.paymentId,
      currency: 'VND',
      status: 'MATCHED',
    });
    expect((await get(path, 'UI:dashboard/payments')).status).toBe(403);
    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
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

      expect((await get(queue, 'UI:dashboard/payments')).status).toBe(403);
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
