import { randomUUID } from 'node:crypto';

import { Metadata, status as GrpcStatus } from '@grpc/grpc-js';
import { firstValueFrom } from 'rxjs';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { PROCESS_ID_METADATA } from '@common/utils/rpc.util';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

describePayment('Payment cancellation', () => {
  const kafka = new PaymentKafkaFixture();
  const fixture = new PaymentFixture({}, kafka);

  beforeAll(async () => {
    await kafka.observe([
      'expired',
      'cancelled',
      'cancelledV2',
      'succeeded',
      'reconciliationRequired',
    ]);
    await fixture.start();
  }, 30_000);

  afterAll(async () => {
    await fixture.close();
    await kafka.close();
  }, 20_000);

  function cancel(paymentId: string, processId: string = randomUUID()) {
    const metadata = new Metadata();

    metadata.set(PROCESS_ID_METADATA, processId);

    return firstValueFrom(fixture.rpc.cancelPayment({ paymentId }, metadata));
  }

  it('publishes one new status version for concurrent cancellation requests', async () => {
    const payment = await fixture.create(createPaymentRequest());
    const processId = randomUUID();

    const [cancelled, retried] = await Promise.all([
      cancel(payment.paymentId, processId),
      cancel(payment.paymentId, processId),
    ]);

    expect(retried).toEqual(cancelled);
    expect(cancelled).toEqual({ ...payment, status: 'CANCELLED' });
    await expect(fixture.get(payment.paymentId)).resolves.toEqual(cancelled);

    const next = await fixture.create(createPaymentRequest());

    await cancel(next.paymentId);
    await waitForKafka(() =>
      kafka.messages.some(({ key }) => key === next.paymentId),
    );

    const events = kafka.messages.filter(
      ({ key }) => key === payment.paymentId,
    );

    expect(events).toHaveLength(1);
    expect(events).toMatchObject([
      {
        key: payment.paymentId,
        topic: kafka.topic('cancelled'),
        metadata: { processId, version: 1 },
        payload: {
          paymentId: payment.paymentId,
          referenceId: payment.referenceId,
          collectionId: payment.collectionId,
          amount: 3_000_000,
          currency: 'VND',
          status: 'CANCELLED',
          reason: 'CALLER_REQUEST',
          statusVersion: 2,
        },
      },
    ]);
  }, 20_000);

  it('publishes booking cancellation on v2 without changing the v1 contract', async () => {
    const payment = await fixture.create(
      createPaymentRequest({
        booking: {
          bookingCode: 'BK123',
          customerName: 'Nguyễn An',
          createdBy: randomUUID(),
          paymentType: 'full',
          totalVnd: 3_000_000,
        },
      }),
    );

    await firstValueFrom(
      fixture.rpc.reviseBookingCollections({
        referenceId: payment.referenceId,
        cancelled: true,
      }),
    );
    await waitForKafka(() =>
      kafka.messages.some(({ key }) => key === payment.paymentId),
    );

    expect(
      kafka.messages.filter(({ key }) => key === payment.paymentId),
    ).toMatchObject([
      {
        topic: kafka.topic('cancelled', 'event', 2),
        metadata: { version: 2 },
        payload: {
          status: 'CANCELLED',
          reason: 'BOOKING_CANCELLED',
          statusVersion: 2,
        },
      },
    ]);
  }, 20_000);

  it('rejects cancellation after a successful transfer', async () => {
    const payment = await fixture.create(createPaymentRequest());

    await fixture.receive(fixture.transfer(payment));

    await expect(cancel(payment.paymentId)).rejects.toMatchObject({
      code: GrpcStatus.ALREADY_EXISTS,
    });
    await expect(fixture.get(payment.paymentId)).resolves.toEqual({
      ...payment,
      status: 'SUCCEEDED',
    });
  });

  it('rejects cancellation once the payment deadline has passed', async () => {
    const payment = await fixture.create(createPaymentRequest());
    const now = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse(payment.expiresAt) + 1);

    try {
      await expect(cancel(payment.paymentId)).rejects.toMatchObject({
        code: GrpcStatus.ALREADY_EXISTS,
      });
    } finally {
      now.mockRestore();
    }
  });

  it('requires reconciliation for money received before or after cancellation when both notifications arrive later', async () => {
    const payment = await fixture.create(createPaymentRequest());
    const before = fixture.transfer(payment);

    const cancelled = await cancel(payment.paymentId);
    const after = fixture.transfer(payment);
    const receipts = await Promise.all([
      fixture.receive(before),
      fixture.receive(after),
    ]);

    await expect(fixture.get(payment.paymentId)).resolves.toEqual(cancelled);
    await waitForKafka(() =>
      receipts.every(({ transactionId }) =>
        kafka.messages.some(({ key }) => key === transactionId),
      ),
    );

    for (const { transactionId } of receipts) {
      expect(
        kafka.messages.find(({ key }) => key === transactionId),
      ).toMatchObject({
        topic: kafka.topic('reconciliation-required'),
        payload: {
          transactionId,
          paymentId: payment.paymentId,
          reason: 'CANCELLED',
        },
      });
    }

    expect(
      kafka.messages.some(
        ({ key, topic }) =>
          key === payment.paymentId && topic === kafka.topic('succeeded'),
      ),
    ).toBe(false);
  }, 20_000);

  it('keeps the cancelled deposit when the caller changes the amount under a new collection', async () => {
    const request = createPaymentRequest();
    const original = await fixture.create(request);
    const cancelled = await cancel(original.paymentId);
    const changed = {
      ...request,
      idempotencyKey: randomUUID(),
      amount: 4_000_000,
    };

    await expect(fixture.create(changed)).rejects.toMatchObject({
      code: GrpcStatus.ALREADY_EXISTS,
    });

    const replacement = await fixture.create({
      ...changed,
      collectionId: randomUUID(),
    });

    expect(replacement.paymentCode).not.toBe(original.paymentCode);
    expect(replacement).toMatchObject({
      referenceId: request.referenceId,
      status: 'PENDING',
      amount: 4_000_000,
    });
    expect(cancelled).toMatchObject({ status: 'CANCELLED', amount: 3_000_000 });
    await expect(fixture.create(request)).resolves.toEqual(cancelled);
    await expect(fixture.get(original.paymentId)).resolves.toEqual(cancelled);
    await expect(fixture.get(replacement.paymentId)).resolves.toEqual(
      replacement,
    );
  });
});
