import { randomUUID } from 'node:crypto';

import { status as GrpcStatus } from '@grpc/grpc-js';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';

describePayment('Payment gRPC', () => {
  const payment = new PaymentFixture();

  beforeAll(() => payment.start(), 20_000);
  afterAll(() => payment.close(), 20_000);

  it('returns pending mock transfer instructions for 15 minutes and preserves them across restart', async () => {
    const request = createPaymentRequest();
    const started = Date.now();
    const deposit = await payment.create(request);
    const finished = Date.now();

    expect(deposit).toMatchObject({
      paymentId: expect.any(String),
      referenceId: request.referenceId,
      collectionId: request.collectionId,
      paymentCode: expect.stringMatching(/^DH[A-HJ-NP-Z2-9]{5}$/),
      amount: 3_000_000,
      currency: 'VND',
      status: 'PENDING',
      bankTransfer: {
        bankCode: 'MOCK',
        accountNumber: '0000000000',
        accountName: 'MOCK ACCOUNT',
        transferContent: deposit.paymentCode,
        qrCodeUrl: expect.stringContaining(deposit.paymentCode),
      },
    });
    expect(Date.parse(deposit.expiresAt)).toBeGreaterThanOrEqual(
      started + 900_000,
    );
    expect(Date.parse(deposit.expiresAt)).toBeLessThanOrEqual(
      finished + 900_000,
    );

    await payment.restart();

    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);
  });

  it('keeps deposit and balance separate for one reference and accepts a 20-minute expiry', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const request = createPaymentRequest({
      referenceId: deposit.referenceId,
      amount: 7_000_000,
      description: 'Phần còn lại',
      expiresInMinutes: 20,
    });
    const started = Date.now();
    const balance = await payment.create(request);
    const finished = Date.now();

    expect(balance.referenceId).toBe(deposit.referenceId);
    expect(balance.collectionId).toBe(request.collectionId);
    expect(balance.paymentId).not.toBe(deposit.paymentId);
    expect(balance.paymentCode).not.toBe(deposit.paymentCode);
    expect(balance.amount).toBe(7_000_000);
    expect(balance.bankTransfer?.accountNumber).toBe(
      deposit.bankTransfer?.accountNumber,
    );
    expect(balance.bankTransfer?.transferContent).toBe(balance.paymentCode);
    expect(Date.parse(balance.expiresAt)).toBeGreaterThanOrEqual(
      started + 1_200_000,
    );
    expect(Date.parse(balance.expiresAt)).toBeLessThanOrEqual(
      finished + 1_200_000,
    );

    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);
    await expect(payment.get(balance.paymentId)).resolves.toEqual(balance);
  });

  it('rejects invalid requests and distinguishes a missing payment from a malformed ID', async () => {
    for (const input of [
      { referenceId: ' ' },
      { collectionId: '' },
      { description: ' ' },
      { idempotencyKey: '' },
      { amount: 0 },
      { amount: -1 },
      { amount: Number.MAX_SAFE_INTEGER + 1 },
      { expiresInMinutes: 0 },
      { expiresInMinutes: -1 },
    ]) {
      await expect(
        payment.create(createPaymentRequest(input)),
      ).rejects.toMatchObject({
        code: GrpcStatus.INVALID_ARGUMENT,
      });
    }

    await expect(payment.get('invalid')).rejects.toMatchObject({
      code: GrpcStatus.INVALID_ARGUMENT,
    });
    await expect(payment.get(randomUUID())).rejects.toMatchObject({
      code: GrpcStatus.NOT_FOUND,
    });
  });
});
