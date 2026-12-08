import { randomUUID } from 'node:crypto';

import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request } from 'express';
import type { Redis } from 'ioredis';
import { catchError } from 'rxjs';

import { RedisProvider } from '@common/configuration/redis.config';
import { clientIpTracker } from '@common/configuration/throttler.config';
import { DEPARTURE_UNAVAILABLE } from '@common/constants/inquiry.constants';
import { normalizeError } from '@common/utils/error.util';

const releaseCooldown = `
  if redis.call('GET', KEYS[1]) == ARGV[1] then
    return redis.call('DEL', KEYS[1])
  end
  return 0
`;

@Injectable()
export class InquiryCooldownInterceptor implements NestInterceptor {
  private readonly logger = new Logger(InquiryCooldownInterceptor.name);
  private readonly redis: Redis;
  private readonly trackIp = clientIpTracker();

  constructor(provider: RedisProvider) {
    this.redis = provider.createClient();
  }

  async intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<Request>();
    const ip = await this.trackIp(request, context);
    const key = `inquiry:submit:${ip}`;
    const token = randomUUID();
    const accepted = await this.redis.set(key, token, 'EX', 5 * 60, 'NX');

    if (!accepted) {
      throw new ThrottlerException();
    }

    return next.handle().pipe(
      catchError(async (error: unknown) => {
        const { statusCode, message } = normalizeError(error);

        if (statusCode === 409 && message === DEPARTURE_UNAVAILABLE) {
          try {
            await this.redis.eval(releaseCooldown, 1, key, token);
          } catch {
            this.logger.warn('Unable to release the inquiry cooldown');
          }
        }

        throw error;
      }),
    );
  }
}
