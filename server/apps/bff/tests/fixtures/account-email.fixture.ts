import type { INestMicroservice } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { KafkaService, sendEmail } from '@common/kafka';
import type {
  EmailCommand,
  EmailResult,
} from '@common/interfaces/kafka/email.dto';
import {
  EMAIL_SOURCE_SERVICE_NAME,
  type EmailSourceServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import { requestGrpcData } from '@common/utils/rpc.util';
import { normalizeError } from '@common/utils/error.util';
import { EmailOutboxPublisher } from '@identity/email-outbox/services/email-outbox.publisher';
import { NotificationService } from '@notification/services/notification.service';

export function connectAccountEmail(
  service: INestMicroservice,
  options: GrpcOptions,
) {
  const kafka = service.get(KafkaService);
  const send = kafka.sendCommand.bind(kafka);
  const notification = new NotificationService(
    new ConfigService({
      EMAIL_CONFIG: { API_KEY: 'test', FROM: 'test@example.test' },
    }),
  );
  kafka.sendCommand = async (topic, payload, metadata) => {
    if (topic !== sendEmail) {
      return send(topic, payload, metadata);
    }

    const command = payload as EmailCommand;
    const client = new ClientGrpcProxy(options.options);

    try {
      const source = client.getService<EmailSourceServiceClient>(
        EMAIL_SOURCE_SERVICE_NAME,
      );
      const { request, status } = await requestGrpcData(
        source.prepareEmail,
        {
          kind: command.kind,
          requestId: command.requestId,
          leaseToken: metadata.messageId!,
        },
        { processId: metadata.processId },
      );

      if (status === 'lost') {
        return;
      }

      let result: EmailResult['status'] =
        status === 'skipped' || status === 'expired' || status === 'retry'
          ? status
          : ('failed' as const);

      if (request) {
        try {
          await notification.sendEmail(request, {
            processId: metadata.processId,
          });
          result = 'sent';
        } catch (error) {
          result = normalizeError(error).statusCode >= 500 ? 'retry' : 'failed';
        }
      }

      await service
        .get(EmailOutboxPublisher)
        .accept({ ...command, status: result }, metadata.messageId!);
    } finally {
      client.close();
    }
  };
}
