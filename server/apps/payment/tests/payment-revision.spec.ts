import { randomUUID } from 'node:crypto';
import { firstValueFrom } from 'rxjs';
import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';

describePayment('Collection adjustments', () => {
  const fixture = new PaymentFixture();
  beforeAll(() => fixture.start());
  afterAll(() => fixture.close());

  it('excludes a matched transfer until Booking accepts the receipt', async () => {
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
    const { transactionId } = await fixture.receive(fixture.transfer(payment));

    const request = {
      bookingCode: 'BK123',
      bookingStatus: 'cancelled',
      totalVnd: payment.amount,
      acceptedPaymentIds: [] as string[],
      refund: {
        bookingId: payment.referenceId,
        amount: payment.amount,
        actorUserId: randomUUID(),
        idempotencyKey: randomUUID(),
        method: 'cash',
        reason: 'booking_cancelled',
        attachmentIds: [],
      },
    };
    const record = () => firstValueFrom(fixture.rpc.createRefund(request));

    expect(await record()).toMatchObject({ refundableVnd: 0 });
    expect(
      (await firstValueFrom(fixture.rpc.findRefundByOperation(request))).refund,
    ).toBeUndefined();

    request.acceptedPaymentIds.push(payment.paymentId);
    expect((await record()).refund?.amount).toBe(payment.amount);

    await expect(
      fixture.adjustments.apply({
        bookingId: payment.referenceId,
        sequence: 1,
        commandId: randomUUID(),
        processId: randomUUID(),
        request: {
          referenceId: payment.referenceId,
          rejectedTransfer: { paymentId: payment.paymentId, transactionId },
        },
      }),
    ).rejects.toThrow('TRANSFER_REFUND_BALANCE');
    expect((await fixture.get(payment.paymentId)).status).toBe('SUCCEEDED');
  });

  it('rejects a delayed QR after a price adjustment and accepts the current price', async () => {
    const request = createPaymentRequest();
    const booking = {
      bookingCode: 'BK123',
      customerName: 'Nguyễn An',
      createdBy: randomUUID(),
      paymentType: 'full',
      totalVnd: request.amount,
      adjustmentSequence: 0,
    };
    const { referenceId } = request;

    await fixture.adjustments.apply({
      bookingId: referenceId,
      sequence: 1,
      commandId: randomUUID(),
      request: { referenceId, totalVnd: 2_000_000 },
      processId: randomUUID(),
    });

    await expect(fixture.create({ ...request, booking })).rejects.toThrow(
      'BOOKING_PAYMENT_UNAVAILABLE',
    );

    const updated = await fixture.create({
      ...request,
      amount: 2_000_000,
      booking: { ...booking, totalVnd: 2_000_000, adjustmentSequence: 1 },
    });
    expect(updated.amount).toBe(2_000_000);
  });

  it('rejects an old refund limit after the order price increases', async () => {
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
    await fixture.receive(fixture.transfer(payment));
    const { referenceId } = payment;
    const revise = (sequence: number, totalVnd: number) =>
      fixture.adjustments.apply({
        bookingId: referenceId,
        sequence,
        commandId: randomUUID(),
        request: { referenceId, totalVnd },
        processId: randomUUID(),
      });
    await revise(1, 2_000_000);
    const request = {
      bookingCode: 'BK123',
      bookingStatus: 'confirmed',
      totalVnd: 2_000_000,
      adjustmentSequence: 1,
      acceptedPaymentIds: [payment.paymentId],
      refund: {
        bookingId: referenceId,
        amount: 1_000_000,
        actorUserId: randomUUID(),
        idempotencyKey: randomUUID(),
        method: 'cash',
        reason: 'other',
        reasonDetail: 'Price adjustment',
        attachmentIds: [],
      },
    };

    await revise(2, 3_000_000);

    await expect(
      firstValueFrom(fixture.rpc.createRefund(request)),
    ).rejects.toThrow('BOOKING_PAYMENT_UNAVAILABLE');
    expect(
      (await firstValueFrom(fixture.rpc.findRefundByOperation(request))).refund,
    ).toBeUndefined();
  });

  it('buffers a gap across restart and returns the original result for a replay', async () => {
    const referenceId = randomUUID();
    const command = (sequence: number, change: object) => ({
      bookingId: referenceId,
      sequence,
      commandId: randomUUID(),
      request: { referenceId, ...change },
      processId: randomUUID(),
    });
    const first = command(1, { totalVnd: 5000000 });
    const second = command(2, { holdExpiresAt: '2030-01-01T00:00:00Z' });
    const third = command(3, { totalVnd: 4000000 });
    const apply = (input: ReturnType<typeof command>) =>
      fixture.adjustments.apply(input);
    const result = await apply(first);
    expect(result).toMatchObject([{ commandId: first.commandId, sequence: 1 }]);
    expect(await apply(third)).toEqual([]);
    await fixture.restart();
    expect(await apply(second)).toMatchObject([
      { commandId: second.commandId, sequence: 2 },
      { commandId: third.commandId, sequence: 3 },
    ]);
    expect(await apply(first)).toEqual(result);
  });
});
