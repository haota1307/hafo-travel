import { Module, type INestApplication } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { json, type RequestHandler } from 'express';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { AssistantController } from '@bff/assistant/controllers/assistant.controller';
import { KnowledgeController } from '@bff/assistant/controllers/knowledge.controller';

@Module({
  imports: [
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.AI_AGENT_SERVICE)]),
  ],
  controllers: [AssistantController, KnowledgeController],
})
export class AssistantModule {}

export function registerKnowledgeBodyParser(
  app: INestApplication,
  globalPrefix: string,
) {
  const prefix = globalPrefix.replace(/^\/+|\/+$/g, '');
  const parse = json({ limit: '400kb' });
  const parseKnowledge: RequestHandler = (request, response, next) => {
    if (
      (request.method === 'POST' && request.path === '/') ||
      (request.method === 'PUT' && /^\/[1-9]\d*\/?$/.test(request.path))
    ) {
      return parse(request, response, next);
    }

    next();
  };

  app.use((prefix ? '/' + prefix : '') + '/knowledge', parseKnowledge);
}
