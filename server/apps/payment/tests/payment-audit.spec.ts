import { firstValueFrom } from 'rxjs';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';

describePayment('Payment request audit atomicity', () => {
  const fixture = new PaymentFixture();

  beforeAll(() => fixture.start(), 20_000);
  afterAll(() => fixture.close(), 20_000);

  it('rolls back cancellation when its audit event cannot be saved', async () => {
    const payment = await fixture.create(createPaymentRequest());
    await fixture.rejectAuditWrites(true);

    try {
      await expect(
        firstValueFrom(
          fixture.rpc.cancelPayment({ paymentId: payment.paymentId }),
        ),
      ).rejects.toThrow();
    } finally {
      await fixture.rejectAuditWrites(false);
    }

    await expect(fixture.get(payment.paymentId)).resolves.toEqual(payment);
  });
});
