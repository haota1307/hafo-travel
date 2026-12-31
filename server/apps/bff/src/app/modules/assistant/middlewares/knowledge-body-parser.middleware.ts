import type { INestApplication } from '@nestjs/common';
import { json, type RequestHandler } from 'express';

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
