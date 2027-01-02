import { DepartureNotificationsPublisher } from '@booking/departure-operations/services/departure-notifications.publisher';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  EMAIL_SOURCE_SERVICE_METHODS,
  EMAIL_SOURCE_SERVICE_NAME,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { EmailLookup } from '@common/interfaces/grpc/notification/v1/notification';
import type { EmailResult } from '@common/interfaces/kafka/email.dto';
import {
  KafkaEvent,
  emailDeliveryResult,
  type KafkaMessageContext,
} from '@common/kafka';
import { BookingEmailPublisher } from '@booking/reservation/services/booking-email.publisher';

@Controller()
export class EmailSourceController {
  constructor(
    private readonly publisher: BookingEmailPublisher,
    private readonly departures: DepartureNotificationsPublisher,
  ) {}

  @GrpcMethod(
    EMAIL_SOURCE_SERVICE_NAME,
    EMAIL_SOURCE_SERVICE_METHODS.PREPARE_EMAIL,
  )
  prepare(request: EmailLookup) {
    return request.kind === 'departure'
      ? this.departures.prepare(request)
      : this.publisher.prepare(request);
  }

  @KafkaEvent(emailDeliveryResult)
  receive(result: EmailResult, { metadata }: KafkaMessageContext) {
    if (
      metadata.source === 'notification' &&
      metadata.causationId &&
      result.source === 'booking'
    ) {
      if (result.kind === 'departure') {
        return this.departures.accept(result, metadata.causationId);
      }

      return this.publisher.accept(result, metadata.causationId);
    }
  }
}
