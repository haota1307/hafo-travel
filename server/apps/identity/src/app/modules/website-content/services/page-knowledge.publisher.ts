import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { KafkaService, knowledgeChanged } from '@common/kafka';
import { OutboxWorker } from '@common/utils/outbox-worker.util';
import { PageKnowledgeRepository } from '@identity/website-content/repositories/page-knowledge.repository';

@Injectable()
export class PageKnowledgePublisher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly worker;
  constructor(repository: PageKnowledgeRepository, kafka: KafkaService) {
    this.worker = new OutboxWorker({
      name: 'page knowledge',
      logger: new Logger(PageKnowledgePublisher.name),
      claim: (now, lease) => repository.claim(now, lease),
      deliver: ({ payload, processId, id }) =>
        kafka.publish(knowledgeChanged, payload, {
          key: 'page:' + payload.key + ':' + payload.locale,
          processId,
          messageId: id,
        }),
      complete: (entry, result, now) => repository.complete(entry, now),
      fail: (entry, failure, now) => repository.fail(entry, failure, now),
      classifyError: () => ({ code: 'broker' }),
    });
  }

  onApplicationBootstrap() {
    this.worker.start();
  }

  onModuleDestroy() {
    return this.worker.stop();
  }
}
