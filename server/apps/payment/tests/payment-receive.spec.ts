import { randomUUID } from 'node:crypto';

import { status as GrpcStatus } from '@grpc/grpc-js';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';

describePayment('Incoming bank transfers', () => {
  const fixture = new PaymentFixture();

  beforeAll(() => fixture.start(), 20_000);
  afterAll(() => fixture.close(), 20_000);

  it('confirms only the deposit and keeps the result after a restart', async () => {
    const request = createPaymentRequest();
    const deposit = await fixture.create(request);
    const balance = await fixture.create(
      createPaymentRequest({
        referenceId: request.referenceId,
        amount: 7_000_000,
        description: 'Phần còn lại',
      }),
    );

    await fixture.receive(fixture.transfer(deposit));
    await fixture.restart();

    await expect(fixture.get(deposit.paymentId)).resolves.toEqual({
      ...deposit,
      status: 'SUCCEEDED',
    });
    await expect(fixture.get(balance.paymentId)).resolves.toEqual(balance);
  });

  it('returns one receipt for concurrent and repeated notifications even if the content changes', async () => {
    const first = await fixture.create(createPaymentRequest());
    const second = await fixture.create(createPaymentRequest());
    const transfer = fixture.transfer(first);

    const [receipt, duplicate] = await Promise.all([
      fixture.receive(transfer),
      fixture.receive(transfer),
    ]);

    expect(duplicate).toEqual(receipt);
    await expect(
      fixture.receive({ ...transfer, content: second.paymentCode }),
    ).resolves.toEqual(receipt);
    await expect(fixture.get(second.paymentId)).resolves.toEqual(second);
  });

  it('allows creation retries but never reopens a paid collection', async () => {
    const request = createPaymentRequest();
    const payment = await fixture.create(request);

    await fixture.receive(fixture.transfer(payment));

    await expect(fixture.create(request)).resolves.toEqual({
      ...payment,
      status: 'SUCCEEDED',
    });
    await expect(
      fixture.create({ ...request, idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject({ code: GrpcStatus.ALREADY_EXISTS });
  });

  it('rejects a transfer into a different account', async () => {
    const payment = await fixture.create(createPaymentRequest());

    await expect(
      fixture.receive(
        fixture.transfer(payment, { accountNumber: '0000000001' }),
      ),
    ).rejects.toMatchObject({ code: GrpcStatus.INVALID_ARGUMENT });
    await expect(fixture.get(payment.paymentId)).resolves.toEqual(payment);
  });

  it.each(['test', 'production'])(
    'disables simulated transfers in %s mode',
    async (mode) => {
      const prefix = `PAYMENT_${mode.toUpperCase()}`;
      const external = new PaymentFixture({
        PAYMENT_MODE: mode,
        [`${prefix}_BANK_CODE`]: 'Vietcombank',
        [`${prefix}_ACCOUNT_NUMBER`]: '0012345678',
        [`${prefix}_ACCOUNT_NAME`]: 'TAI KHOAN THU',
        [`${prefix}_WEBHOOK_SECRET`]: randomUUID(),
        [`${prefix}_API_TOKEN`]: randomUUID(),
      });

      try {
        await external.start();
        const payment = await external.create(createPaymentRequest());

        await expect(
          external.receive(external.transfer(payment)),
        ).rejects.toMatchObject({
          code: GrpcStatus.PERMISSION_DENIED,
        });
        await expect(external.get(payment.paymentId)).resolves.toEqual(payment);
      } finally {
        await external.close();
      }
    },
    20_000,
  );
});
