import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { BadRequestException, Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  KNOWLEDGE_SERVICE_METHODS,
  type KnowledgeBatch,
  KNOWLEDGE_SERVICE_NAME,
  type KnowledgeKey,
  type KnowledgeDraft,
  type KnowledgeUpdate,
  type KnowledgeToggle,
  type KnowledgeQuery,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import { grpcCallContext } from '@common/utils/rpc.util';
import { KnowledgeService } from '@ai-agent/tools/services/knowledge.service';
import { KnowledgeRepository } from '@ai-agent/tools/repositories/knowledge.repository';

@Controller()
export class KnowledgeController {
  constructor(
    private readonly documents: KnowledgeRepository,
    private readonly knowledge: KnowledgeService,
  ) {}

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.LIST)
  async list() {
    return { items: await this.documents.list() };
  }

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.READ)
  read({ id }: KnowledgeKey) {
    return this.documents.read(id);
  }

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.CREATE)
  create(draft: KnowledgeDraft) {
    return this.documents.create(draft);
  }

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.UPDATE)
  update({ id, draft }: KnowledgeUpdate) {
    if (!draft) {
      throw new BadRequestException();
    }

    return this.documents.update(id, draft);
  }

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.DELETE)
  remove({ id }: KnowledgeKey) {
    return this.documents.remove(id);
  }

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.SET_ENABLED)
  toggle(
    input: KnowledgeToggle,
    metadata: Metadata,
    call: ServerUnaryCall<unknown, unknown>,
  ) {
    return this.knowledge.setEnabled(input, grpcCallContext(metadata, call));
  }

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.BULK_ENABLE)
  bulkEnable(
    input: KnowledgeBatch,
    metadata: Metadata,
    call: ServerUnaryCall<unknown, unknown>,
  ) {
    return this.knowledge.bulkEnable(input, grpcCallContext(metadata, call));
  }

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.BULK_DISABLE)
  bulkDisable(input: KnowledgeBatch) {
    return this.knowledge.bulkDisable(input);
  }

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.SYNC)
  sync(
    { id }: KnowledgeKey,
    metadata: Metadata,
    call: ServerUnaryCall<unknown, unknown>,
  ) {
    return this.knowledge.syncSource(id, grpcCallContext(metadata, call));
  }

  @GrpcMethod(KNOWLEDGE_SERVICE_NAME, KNOWLEDGE_SERVICE_METHODS.PREVIEW)
  preview(
    input: KnowledgeQuery,
    metadata: Metadata,
    call: ServerUnaryCall<unknown, unknown>,
  ) {
    return this.knowledge.preview(input, grpcCallContext(metadata, call));
  }
}
