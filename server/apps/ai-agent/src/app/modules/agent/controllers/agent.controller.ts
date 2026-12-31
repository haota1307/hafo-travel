import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  ASSISTANT_SERVICE_METHODS,
  ASSISTANT_SERVICE_NAME,
  type AssistantRequest,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import { grpcCallContext } from '@common/utils/rpc.util';
import { AgentService } from '@ai-agent/agent/services/agent.service';

@Controller()
export class AgentController {
  constructor(private readonly agent: AgentService) {}

  @GrpcMethod(ASSISTANT_SERVICE_NAME, ASSISTANT_SERVICE_METHODS.SEND)
  send(
    input: AssistantRequest,
    metadata: Metadata,
    call: ServerUnaryCall<unknown, unknown>,
  ) {
    return this.agent.send(input, grpcCallContext(metadata, call));
  }
}
