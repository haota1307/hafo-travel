import { BlockList, isIP } from 'node:net';

import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import {
  normalizeIp,
  type ThrottlerGetTrackerFunction,
  ThrottlerModule,
} from '@nestjs/throttler';
import type { Request } from 'express';

import { MetadataKeys } from '@common/constants/common.constants';

import { RedisModule, RedisProvider } from './redis.config';

export function clientIpTracker(
  configured: string,
): ThrottlerGetTrackerFunction {
  const proxies = new BlockList();

  for (const ip of configured
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)) {
    proxies.addAddress(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');
  }

  return (request) => {
    const { socket, headers } = request as Request;
    const peer = socket.remoteAddress ?? '';
    const forwarded = headers['x-forwarded-for'];

    if (
      peer &&
      typeof forwarded === 'string' &&
      isIP(forwarded) &&
      proxies.check(peer, isIP(peer) === 6 ? 'ipv6' : 'ipv4')
    ) {
      return normalizeIp(forwarded);
    }

    return normalizeIp(peer);
  };
}

export const ThrottlerProvider = ThrottlerModule.forRootAsync({
  imports: [RedisModule],
  inject: [RedisProvider],
  useFactory: (redisProvider: RedisProvider) => ({
    throttlers: [
      {
        ttl: 60000,
        limit: 100,
        getTracker: clientIpTracker(
          process.env['TRUSTED_NEXT_PROXY_IPS'] ?? '127.0.0.1,::1',
        ),
      },
      {
        name: 'account',
        ttl: 60000,
        limit: 10,
        skipIf: (context) =>
          !Reflect.getMetadata(
            MetadataKeys.LOGIN_THROTTLE,
            context.getHandler(),
          ),
        getTracker: (request) => {
          const email: unknown = request['body']?.email;

          return typeof email === 'string' ? email.trim().toLowerCase() : '';
        },
      },
    ],
    errorMessage: 'Too many requests, please try again later.',
    storage: new ThrottlerStorageRedisService(redisProvider.createClient()),
  }),
});
