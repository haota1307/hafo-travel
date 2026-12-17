import { randomUUID } from 'node:crypto';

import { status as GrpcStatus } from '@grpc/grpc-js';
import { firstValueFrom } from 'rxjs';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { ProducerNetwork } from '@common/kafka-test/kafka-producer-network';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

describePayment('Payment outbox recovery', () => {
  let kafka: PaymentKafkaFixture;
  let fixture: PaymentFixture;
  let network: ProducerNetwork;

  beforeEach(async () => {
    kafka = new PaymentKafkaFixture();
    network = new ProducerNetwork();
    fixture = new PaymentFixture({}, kafka);
    fixture.producerOptions = {
      socketFactory: network.socketFactory,
      retry: { retries: 0, initialRetryTime: 25, maxRetryTime: 100 },
    };

    await kafka.observe(['succeeded']);
  }, 30_000);

  afterEach(async () => {
    await fixture.close();
    await kafka.close();
  }, 20_000);

  it('redelivers the same success when the broker acknowledgement is lost', async () => {
    await fixture.start();
    const payment = await fixture.create(createPaymentRequest());
    const transfer = fixture.transfer(payment);
    const processId = randomUUID();

    network.dropAcknowledgementFor = payment.paymentId;

    const receipt = await fixture.receive(transfer, processId);

    await waitForKafka(() => kafka.messages.length > 0 && !network.online);
    const [first] = kafka.messages;

    await expect(fixture.get(payment.paymentId)).resolves.toEqual({
      ...payment,
      status: 'SUCCEEDED',
    });
    await expect(fixture.pendingEventIds()).resolves.toEqual([
      first.metadata.messageId,
    ]);
    expect(first).toMatchObject({
      topic: kafka.topic('succeeded'),
      key: payment.paymentId,
      metadata: { messageId: expect.any(String), processId, version: 1 },
      payload: {
        transactionId: receipt.transactionId,
        status: 'SUCCEEDED',
        statusVersion: 2,
      },
    });

    await fixture.restart();
    network.online = true;
    await waitForKafka(() => kafka.messages.length >= 2);
    await waitForKafka(
      async () => (await fixture.pendingEventIds()).length === 0,
    );

    const [, retry] = kafka.messages;

    expect(retry.offset).not.toBe(first.offset);
    expect(retry).toMatchObject({
      topic: first.topic,
      key: first.key,
      metadata: {
        messageId: first.metadata.messageId,
        processId,
        version: 1,
      },
      payload: first.payload,
    });
    await expect(fixture.receive(transfer)).resolves.toEqual(receipt);
    await expect(
      firstValueFrom(fixture.rpc.listTransactions({})),
    ).resolves.toMatchObject({
      total: 1,
      transactions: [
        { transactionId: receipt.transactionId, paymentId: payment.paymentId },
      ],
    });
    await expect(fixture.get(payment.paymentId)).resolves.toEqual({
      ...payment,
      status: 'SUCCEEDED',
    });
  }, 20_000);

  it('keeps success across a restart while disconnected and delivers it on reconnection', async () => {
    network.online = false;

    await fixture.start();
    const payment = await fixture.create(createPaymentRequest());
    const processId = randomUUID();
    const receipt = await fixture.receive(fixture.transfer(payment), processId);
    const pending = await fixture.pendingEventIds();

    expect(network.refused).toBe(true);
    expect(pending).toHaveLength(1);

    await fixture.restart();

    await expect(fixture.get(payment.paymentId)).resolves.toEqual({
      ...payment,
      status: 'SUCCEEDED',
    });
    await expect(fixture.pendingEventIds()).resolves.toEqual(pending);
    expect(kafka.messages).toHaveLength(0);

    network.online = true;
    await waitForKafka(() => kafka.messages.length > 0);
    await waitForKafka(
      async () => (await fixture.pendingEventIds()).length === 0,
    );

    expect(kafka.messages).toMatchObject([
      {
        topic: kafka.topic('succeeded'),
        key: payment.paymentId,
        metadata: { messageId: pending[0], processId, version: 1 },
        payload: {
          status: 'SUCCEEDED',
          statusVersion: 2,
          transactionId: receipt.transactionId,
        },
      },
    ]);
  }, 20_000);

  it('rolls back the transfer and its event when PostgreSQL rejects an outbox write', async () => {
    await fixture.start();
    const payment = await fixture.create(createPaymentRequest());
    const transfer = fixture.transfer(payment);

    await fixture.rejectOutboxWrites(true);

    try {
      await expect(fixture.receive(transfer)).rejects.toMatchObject({
        code: GrpcStatus.INTERNAL,
      });
    } finally {
      await fixture.rejectOutboxWrites(false);
    }

    await expect(fixture.get(payment.paymentId)).resolves.toEqual(payment);
    await expect(
      firstValueFrom(fixture.rpc.listTransactions({})),
    ).resolves.toMatchObject({ total: 0 });
    await expect(fixture.pendingEventIds()).resolves.toEqual([]);

    const other = await fixture.create(createPaymentRequest());

    await fixture.receive(fixture.transfer(other));
    await waitForKafka(() =>
      kafka.messages.some(({ key }) => key === other.paymentId),
    );

    expect(kafka.messages).toMatchObject([{ key: other.paymentId }]);

    const receipt = await fixture.receive(transfer);

    await waitForKafka(() =>
      kafka.messages.some(({ key }) => key === payment.paymentId),
    );

    await expect(fixture.get(payment.paymentId)).resolves.toEqual({
      ...payment,
      status: 'SUCCEEDED',
    });
    expect(kafka.messages).toMatchObject([
      { key: other.paymentId },
      {
        key: payment.paymentId,
        payload: {
          transactionId: receipt.transactionId,
          statusVersion: 2,
          status: 'SUCCEEDED',
        },
      },
    ]);
  }, 20_000);
});
