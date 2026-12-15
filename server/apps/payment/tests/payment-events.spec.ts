import { randomUUID } from 'node:crypto';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

describePayment('Payment events', () => {
  const kafka = new PaymentKafkaFixture();
  const fixture = new PaymentFixture({}, kafka);

  beforeAll(async () => {
    await kafka.observe(['succeeded']);
    await fixture.start();
  }, 30_000);

  afterAll(async () => {
    await fixture.close();
    await kafka.close();
  }, 20_000);

  it('delivers one success for simultaneous notifications with the new status version', async () => {
    const payment = await fixture.create(createPaymentRequest());
    const transfer = fixture.transfer(payment);
    const processId = randomUUID();

    const [receipt] = await Promise.all([
      fixture.receive(transfer, processId),
      fixture.receive(transfer, processId),
    ]);

    await waitForKafka(() => kafka.messages.length > 0);

    expect(kafka.messages).toEqual([
      expect.objectContaining({
        key: payment.paymentId,
        topic: kafka.topic('succeeded'),
        metadata: expect.objectContaining({
          messageId: expect.any(String),
          processId,
          version: 1,
          source: 'payment',
        }),
        payload: expect.objectContaining({
          referenceId: payment.referenceId,
          collectionId: payment.collectionId,
          paymentId: payment.paymentId,
          transactionId: receipt.transactionId,
          amount: 3_000_000,
          currency: 'VND',
          status: 'SUCCEEDED',
          statusVersion: 2,
        }),
      }),
    ]);
  }, 20_000);
});
