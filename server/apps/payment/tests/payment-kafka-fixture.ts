import { Injectable } from '@nestjs/common';

import { KafkaEvent, type KafkaMessageContext } from '@common/kafka';
import { KafkaFixture } from '@common/kafka-test/kafka-fixture';

import { PaymentEvents } from '@payment/transaction/payment-events';

export class PaymentKafkaFixture extends KafkaFixture {
  readonly topics = new PaymentEvents((action, version) =>
    this.topic(action, 'event', version),
  );
  readonly messages: (KafkaMessageContext & { payload: object })[] = [];

  async observe(names: (keyof PaymentEvents)[]) {
    const { messages, topics } = this;
    const consumers = [];

    for (const name of names) {
      const topic = topics[name];

      await this.createTopic(topic);

      @Injectable()
      class Subscriber {
        @KafkaEvent(topic, { failurePolicy: 'PAUSE_PARTITION' })
        receive(payload: object, context: KafkaMessageContext) {
          messages.push({ ...context, payload });
        }
      }

      consumers.push(Subscriber);
    }

    await this.startApp(consumers, {
      mode: 'CONSUMER',
      startPosition: 'EARLIEST',
    });
  }
}
