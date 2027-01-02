import {
  PaymentAdjustment,
  PaymentAdjustmentResult,
} from '@common/interfaces/kafka/payment-adjustment.dto';
import { defineKafkaTopic } from '@common/kafka';
import { PaymentAdjustmentService } from '@payment/transaction/services/payment-adjustment.service';
import type { PaymentFixture } from '@payment/test/payment-fixture';
import { createHmac, randomUUID } from 'node:crypto';

import { ConfigService } from '@nestjs/config';
import type { ClientGrpc } from '@nestjs/microservices';
import { validateOrReject } from 'class-validator';
import { DataSource } from 'typeorm';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  RedisConfiguration,
  RedisProvider,
} from '@common/configuration/redis.config';
import type { Payment } from '@common/interfaces/grpc/payment/v1/payment';
import type { PaymentSucceededDto } from '@common/interfaces/kafka/payment-events.dto';
import { KafkaService } from '@common/kafka';
import { SagaOrchestrationWorker } from '@common/saga-orchestration';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import { BookingClock } from '@booking/common/booking-clock';
import { BookingPaymentUpdatesService } from '@booking/reservation/services/booking-payment-updates.service';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import {
  BookingSagaOptions,
  bookingSagaServiceProviders,
} from '@booking/reservation/sagas/booking-saga.providers';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';
import { BookingReceiptService } from '@booking/reservation/services/booking-receipt.service';
import { BookingRefundService } from '@booking/reservation/services/booking-refund.service';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

export const kafka = new PaymentKafkaFixture();
const adjustPayment = defineKafkaTopic(
  kafka.topic('adjust-collections', 'command'),
  'command',
  PaymentAdjustment,
  kafka.groupId('adjustments'),
);
const paymentAdjusted = defineKafkaTopic(
  kafka.topic('collections-adjusted'),
  'event',
  PaymentAdjustmentResult,
);

jest.doMock('@common/kafka', () => ({
  ...jest.requireActual('@common/kafka'),
  adjustPayment,
  paymentAdjusted,
}));

export async function startAdjustmentConsumer(
  payment: PaymentFixture,
  options: Partial<import('@common/kafka').KafkaModuleOptions> = {},
) {
  const { PaymentAdjustmentConsumer } = jest.requireActual<
    typeof import('@payment/transaction/controllers/payment-adjustment.consumer')
  >('@payment/transaction/controllers/payment-adjustment.consumer');
  await kafka.createTopic(adjustPayment);
  await kafka.createTopic(paymentAdjusted);

  return kafka.startApp(
    [
      PaymentAdjustmentConsumer,
      { provide: PaymentAdjustmentService, useValue: payment.adjustments },
    ],
    {
      mode: 'BOTH',
      clientId: 'payment',
      groupId: kafka.groupId('adjustments'),
      ...options,
      startPosition: 'EARLIEST',
    },
  );
}

export const bookingRedisProvider = {
  provide: RedisProvider,
  useFactory: async () => {
    const redis = new RedisConfiguration();

    await validateOrReject(redis);

    return new RedisProvider(new ConfigService({ REDIS_CONFIG: redis }));
  },
};

export async function transfer(
  base: string,
  secret: string,
  id: number,
  content: string,
  transferAmount = 21_700_000,
  transactionDate = new Date().toISOString(),
  code: string | null = null,
) {
  const body = JSON.stringify({
    id,
    gateway: 'Vietcombank',
    accountNumber: '0012345678',
    transactionDate,
    transferType: 'in',
    transferAmount,
    content,
    code,
    referenceCode: `SB${id}`,
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', secret)
    .update(timestamp + '.' + body)
    .digest('hex');
  const response = await fetch(base + '/payments/webhooks/sepay', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-SePay-Timestamp': timestamp,
      'X-SePay-Signature': 'sha256=' + signature,
    },
    body,
  });

  expect(response.status).toBe(200);
}

export async function replayPayment(paymentId: string, conflicting?: Payment) {
  const message = kafka.messages.find(
    ({ key, topic }) => key === paymentId && topic === kafka.topics.succeeded,
  );

  if (!message) {
    throw new Error('Expected a payment success event');
  }

  const app = await kafka.startApp([], {
    mode: 'PRODUCER',
    clientId: 'payment',
  });
  const producer = app.get(KafkaService);
  const topic = kafka.topics.succeeded;
  const event = message.payload as PaymentSucceededDto;

  await producer.publish(topic, event, {
    key: paymentId,
    messageId: message.metadata.messageId,
  });
  await producer.publish(
    topic,
    { ...event, statusVersion: 1 },
    { key: paymentId },
  );

  if (conflicting) {
    const { paymentId, referenceId, collectionId, amount } = conflicting;
    const unmatched = {
      ...event,
      paymentId,
      referenceId,
      collectionId,
      amount,
      transactionId: randomUUID(),
    };

    await producer.publish(topic, unmatched, {
      key: paymentId,
      messageId: message.metadata.messageId,
    });
    await producer.publish(topic, unmatched, { key: paymentId });
  }

  await kafka.closeApp(app);
  await waitForReceipts();
}

export async function waitForReceipts(topic: string = kafka.topics.succeeded) {
  const [{ high }] = await kafka.admin.fetchTopicOffsets(topic);

  await waitForKafka(async () => {
    const [committed] = await kafka.admin.fetchOffsets({
      groupId: kafka.groupId('booking'),
      topics: [topic],
    });

    return committed.partitions[0].offset === high;
  });
}

export async function startBookingConsumer(
  database: DataSource,
  now: () => Date,
  payment: ClientGrpc,
  options: Partial<import('@common/kafka').KafkaModuleOptions> = {},
) {
  const { PaymentAdjustmentService: BookingAdjustments } = jest.requireActual<
    typeof import('@booking/reservation/services/payment-adjustment.service')
  >('@booking/reservation/services/payment-adjustment.service');
  const { PaymentConsumer } = jest.requireActual<
    typeof import('@booking/reservation/consumers/payment.consumer')
  >('@booking/reservation/consumers/payment.consumer');

  await Promise.all([
    kafka.createTopic(adjustPayment),
    kafka.createTopic(paymentAdjusted),
    kafka.createTopic(kafka.topics.expired),
    kafka.createTopic(kafka.topics.cancelled),
    kafka.createTopic(kafka.topics.refundChanged),
  ]);

  return kafka.startApp(
    [
      PaymentConsumer,
      BookingAdjustments,
      BookingReceiptService,
      BookingRefundService,
      BookingPaymentRepository,
      BookingPaymentService,
      { provide: GRPC_SERVICES.PAYMENT_SERVICE, useValue: payment },
      ...bookingSagaServiceProviders,
      {
        provide: SagaOrchestrationWorker,
        inject: [BookingSagaOptions],
        useFactory: (options: BookingSagaOptions) =>
          new SagaOrchestrationWorker({ ...options, worker: undefined }),
      },
      BookingPaymentUpdatesService,
      bookingRedisProvider,
      { provide: BookingClock, useValue: { now } },
      { provide: DataSource, useValue: database },
    ],
    {
      mode: 'BOTH',
      clientId: 'booking',
      ...options,
      groupId: kafka.groupId('booking'),
      startPosition: 'EARLIEST',
    },
  );
}
