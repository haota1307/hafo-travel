import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request } from 'express';
import type { Redis } from 'ioredis';

import { RedisProvider } from '@common/configuration/redis.config';
import { clientIpTracker } from '@common/configuration/throttler.config';

@Injectable()
export class InquiryCooldownGuard implements CanActivate {
  private readonly redis: Redis;
  private readonly trackIp = clientIpTracker();

  constructor(provider: RedisProvider) {
    this.redis = provider.createClient();
  }

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const ip = await this.trackIp(request, context);
    const accepted = await this.redis.set(
      `inquiry:submit:${ip}`,
      '1',
      'EX',
      5 * 60,
      'NX',
    );

    if (!accepted) {
      throw new ThrottlerException();
    }

    return true;
  }
}
