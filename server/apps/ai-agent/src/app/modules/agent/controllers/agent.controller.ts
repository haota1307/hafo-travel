import type {
  Metadata,
  ServerUnaryCall,
  ServerWritableStream,
} from '@grpc/grpc-js';
import { Observable } from 'rxjs';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  ASSISTANT_SERVICE_METHODS,
  ASSISTANT_SERVICE_NAME,
  type AssistantRequest,
  type AssistantEvent,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import { grpcCallContext } from '@common/utils/rpc.util';
import { AgentService } from '@ai-agent/agent/services/agent.service';

@Controller()
export class AgentController {
  constructor(private readonly agent: AgentService) {}

  @GrpcMethod(ASSISTANT_SERVICE_NAME, ASSISTANT_SERVICE_METHODS.STREAM)
  stream(
    input: AssistantRequest,
    metadata: Metadata,
    call: ServerWritableStream<AssistantRequest, AssistantEvent>,
  ) {
    const context = grpcCallContext(metadata, call);

    return new Observable<AssistantEvent>((subscriber) => {
      this.agent
        .send(input, context, (event) => subscriber.next(event))
        .then(
          (result) => {
            subscriber.next({ result });
            subscriber.complete();
          },
          (error: unknown) => subscriber.error(error),
        );
    });
  }

  @GrpcMethod(ASSISTANT_SERVICE_NAME, ASSISTANT_SERVICE_METHODS.SEND)
  send(
    input: AssistantRequest,
    metadata: Metadata,
    call: ServerUnaryCall<unknown, unknown>,
  ) {
    return this.agent.send(input, grpcCallContext(metadata, call));
  }
}
