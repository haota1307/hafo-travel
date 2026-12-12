import {
  BadRequestException,
  createParamDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { Request } from 'express';

export const IdempotencyKey = createParamDecorator(
  (_: unknown, context: ExecutionContext): string | undefined => {
    const key = context
      .switchToHttp()
      .getRequest<Request>()
      .get('Idempotency-Key');

    if (key === undefined) {
      return undefined;
    }
    if (!isUUID(key, '4')) {
      throw new BadRequestException('Invalid Idempotency-Key');
    }

    return key.toLowerCase();
  },
);
