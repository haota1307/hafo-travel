import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  CONVERSATION_SERVICE_METHODS,
  CONVERSATION_SERVICE_NAME,
  type ConversationKey,
  type Owner,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import { ConversationRepository } from '@ai-agent/conversation/repositories/conversation.repository';

@Controller()
export class ConversationController {
  constructor(private readonly conversations: ConversationRepository) {}

  @GrpcMethod(CONVERSATION_SERVICE_NAME, CONVERSATION_SERVICE_METHODS.LIST)
  async list({ userId }: Owner) {
    return { items: await this.conversations.list(userId) };
  }

  @GrpcMethod(CONVERSATION_SERVICE_NAME, CONVERSATION_SERVICE_METHODS.READ)
  read(input: ConversationKey) {
    return this.conversations.read(input);
  }

  @GrpcMethod(CONVERSATION_SERVICE_NAME, CONVERSATION_SERVICE_METHODS.DELETE)
  delete(input: ConversationKey) {
    return this.conversations.delete(input);
  }

  @GrpcMethod(
    CONVERSATION_SERVICE_NAME,
    CONVERSATION_SERVICE_METHODS.LIST_PREFERENCES,
  )
  async preferences({ userId }: Owner) {
    return { items: await this.conversations.preferences(userId) };
  }

  @GrpcMethod(
    CONVERSATION_SERVICE_NAME,
    CONVERSATION_SERVICE_METHODS.CONFIRM_PREFERENCE,
  )
  confirm(input: ConversationKey) {
    return this.conversations.confirm(input);
  }

  @GrpcMethod(
    CONVERSATION_SERVICE_NAME,
    CONVERSATION_SERVICE_METHODS.FORGET_PREFERENCE,
  )
  forget(input: ConversationKey) {
    return this.conversations.forget(input);
  }
}
