import { randomUUID } from 'node:crypto';

import { status as GrpcStatus } from '@grpc/grpc-js';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';

describePayment('Payment creation idempotency', () => {
  const payment = new PaymentFixture();

  beforeAll(() => payment.start(), 20_000);
  afterAll(() => payment.close(), 20_000);

  it('returns the original payment for concurrent retries and after a restart', async () => {
    const request = createPaymentRequest();
    const [created, retried] = await Promise.all([
      payment.create(request),
      payment.create(request),
    ]);

    expect(retried).toEqual(created);

    await payment.restart();

    await expect(payment.create(request)).resolves.toEqual(created);
  });

  it('rejects a different payload for an existing key', async () => {
    const request = createPaymentRequest();
    const original = await payment.create(request);

    for (const change of [
      { amount: 4_000_000 },
      { description: 'Thu phần còn lại' },
      { expiresInMinutes: 20 },
      { referenceId: 'other-reference' },
      { collectionId: 'other-collection' },
    ]) {
      await expect(
        payment.create({ ...request, ...change }),
      ).rejects.toMatchObject({
        code: GrpcStatus.ALREADY_EXISTS,
      });
    }

    await expect(payment.create(request)).resolves.toEqual(original);
  });

  it('reuses a pending payment with new keys even when created concurrently', async () => {
    const request = createPaymentRequest({ expiresInMinutes: 20 });
    const other = { ...request, idempotencyKey: randomUUID() };
    const [created, concurrent] = await Promise.all([
      payment.create(request),
      payment.create(other),
    ]);

    expect(concurrent).toEqual(created);

    const reopened = { ...request, idempotencyKey: randomUUID() };

    await expect(payment.create(reopened)).resolves.toEqual(created);
    await expect(
      payment.create({ ...reopened, collectionId: randomUUID() }),
    ).rejects.toMatchObject({ code: GrpcStatus.ALREADY_EXISTS });
  });

  it('keeps the amount fixed when a new key is used for the same collection', async () => {
    const request = createPaymentRequest();
    const original = await payment.create(request);
    const reopened = { ...request, idempotencyKey: randomUUID() };

    await expect(
      payment.create({ ...reopened, amount: 4_000_000 }),
    ).rejects.toMatchObject({ code: GrpcStatus.ALREADY_EXISTS });
    await expect(payment.create(reopened)).resolves.toEqual(original);
  });

  it('creates a fresh payment when retrying a rolled-back write', async () => {
    const request = createPaymentRequest();

    await payment.rejectIdempotencyWrites(true);

    try {
      await expect(payment.create(request)).rejects.toMatchObject({
        code: GrpcStatus.INTERNAL,
      });
    } finally {
      await payment.rejectIdempotencyWrites(false);
    }

    const started = Date.now();
    const retried = await payment.create(request);

    expect(Date.parse(retried.expiresAt)).toBeGreaterThanOrEqual(
      started + 900_000,
    );
    await expect(payment.get(retried.paymentId)).resolves.toEqual(retried);
    await expect(payment.create(request)).resolves.toEqual(retried);
  });
});
