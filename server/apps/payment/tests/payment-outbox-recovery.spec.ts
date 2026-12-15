import { Socket } from 'node:net';

import { status as GrpcStatus } from '@grpc/grpc-js';
import type { ISocketFactory } from 'kafkajs';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

class ProducerSocket extends Socket {
  constructor(private readonly network: ProducerNetwork) {
    super();
  }

  override _write(
    data: Buffer,
    encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ) {
    const paymentId = this.network.dropAcknowledgementFor;

    if (paymentId && data.includes(paymentId)) {
      this.network.dropAcknowledgementFor = undefined;
      this.pause();
      this.once('readable', () => {
        this.network.online = false;
        this.destroy(
          Object.assign(new Error('Connection reset'), { code: 'ECONNRESET' }),
        );
      });
    }

    super._write(data, encoding, callback);
  }
}

class ProducerNetwork {
  online = true;
  refused = false;
  dropAcknowledgementFor?: string;

  readonly socketFactory: ISocketFactory = ({ host, port, onConnect }) => {
    const socket = new ProducerSocket(this);

    if (!this.online) {
      this.refused = true;
      queueMicrotask(() =>
        socket.destroy(
          Object.assign(new Error('Connection refused'), {
            code: 'ECONNREFUSED',
          }),
        ),
      );

      return socket;
    }

    return socket.connect({ host, port }, onConnect);
  };
}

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

    network.dropAcknowledgementFor = payment.paymentId;
    const receipt = await fixture.receive(transfer);

    await waitForKafka(() => kafka.messages.length > 0 && !network.online);
    const [first] = kafka.messages;

    expect(first).toMatchObject({
      key: payment.paymentId,
      metadata: { messageId: expect.any(String) },
      payload: {
        transactionId: receipt.transactionId,
        status: 'SUCCEEDED',
        statusVersion: 2,
      },
    });

    await fixture.restart();
    network.online = true;
    await waitForKafka(() => kafka.messages.length >= 2);

    const [, retry] = kafka.messages;

    expect(retry.offset).not.toBe(first.offset);
    expect(retry).toMatchObject({
      key: first.key,
      metadata: {
        messageId: first.metadata.messageId,
        processId: first.metadata.processId,
      },
      payload: first.payload,
    });
    await expect(fixture.receive(transfer)).resolves.toEqual(receipt);
    await expect(fixture.get(payment.paymentId)).resolves.toEqual({
      ...payment,
      status: 'SUCCEEDED',
    });
  }, 20_000);

  it('keeps success across a restart while disconnected and delivers it on reconnection', async () => {
    network.online = false;
    await fixture.start();
    const payment = await fixture.create(createPaymentRequest());
    const receipt = await fixture.receive(fixture.transfer(payment));

    expect(network.refused).toBe(true);
    await fixture.restart();

    await expect(fixture.get(payment.paymentId)).resolves.toEqual({
      ...payment,
      status: 'SUCCEEDED',
    });
    expect(kafka.messages).toHaveLength(0);

    network.online = true;
    await waitForKafka(() => kafka.messages.length > 0);

    expect(kafka.messages).toMatchObject([
      {
        key: payment.paymentId,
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
