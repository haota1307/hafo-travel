import { Controller, Module } from '@nestjs/common';

import {
  defineKafkaTopic,
  KafkaEvent,
  KafkaHealthService,
  type KafkaMessageContext,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';

describe('Kafka controller', () => {
  let fixture: KafkaFixture;

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it('delivers the original JSON-shaped key and the validated DTO to a registered controller', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const key = '{ "id": 123 }';
    const received: { payment: PaymentPaidDto; key: string }[] = [];

    @Controller()
    class PaymentController {
      @KafkaEvent(topic)
      onPayment(payment: PaymentPaidDto, { key }: KafkaMessageContext) {
        received.push({ payment, key });
      }
    }

    @Module({})
    class PaymentModule {}

    await fixture.createTopic(topic);
    const app = await fixture.startApp([], {}, [
      { module: PaymentModule, controllers: [PaymentController] },
    ]);

    expect(app.get(KafkaHealthService).check().consumer).toBe('healthy');

    await app.get(KafkaService).publish(topic, { amount: 100 }, { key });
    await waitForKafka(() => received.length > 0);

    expect(received).toEqual([{ payment: { amount: 100 }, key }]);
    expect(received[0].payment).toBeInstanceOf(PaymentPaidDto);
  });
});
