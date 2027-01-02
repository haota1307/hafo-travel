import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  EMAIL_SOURCE_SERVICE_METHODS,
  EMAIL_SOURCE_SERVICE_NAME,
} from '@common/interfaces/grpc/identity/v1/identity';
import type { EmailLookup } from '@common/interfaces/grpc/notification/v1/notification';
import type { EmailResult } from '@common/interfaces/kafka/email.dto';
import {
  KafkaEvent,
  emailDeliveryResult,
  type KafkaMessageContext,
} from '@common/kafka';
import { EmailOutboxPublisher } from '@identity/email-outbox/services/email-outbox.publisher';

@Controller()
export class AccountEmailController {
  constructor(private readonly publisher: EmailOutboxPublisher) {}

  @GrpcMethod(
    EMAIL_SOURCE_SERVICE_NAME,
    EMAIL_SOURCE_SERVICE_METHODS.PREPARE_EMAIL,
  )
  prepare(request: EmailLookup) {
    return this.publisher.prepare(request);
  }

  @KafkaEvent(emailDeliveryResult)
  receive(result: EmailResult, { metadata }: KafkaMessageContext) {
    if (
      metadata.source === 'notification' &&
      metadata.causationId &&
      result.source === 'identity' &&
      result.kind === 'account'
    ) {
      return this.publisher.accept(result, metadata.causationId);
    }
  }
}
