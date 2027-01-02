import { EmailCommand, EmailResult } from '@common/interfaces/kafka/email.dto';
import { defineKafkaTopic } from './kafka-topic';

export const sendEmail = defineKafkaTopic(
  'email.command.send.v1',
  'command',
  EmailCommand,
  'notification',
);
export const emailDeliveryResult = defineKafkaTopic(
  'email.event.delivery-result.v1',
  'event',
  EmailResult,
);
