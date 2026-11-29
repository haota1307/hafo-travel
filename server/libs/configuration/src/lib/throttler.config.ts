import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { ThrottlerModule } from '@nestjs/throttler';

import { MetadataKeys } from '@common/constants/common.constants';

import { RedisModule, RedisProvider } from './redis.config';

export const ThrottlerProvider = ThrottlerModule.forRootAsync({
  imports: [RedisModule],
  inject: [RedisProvider],
  useFactory: (redisProvider: RedisProvider) => ({
    throttlers: [
      {
        ttl: 60000,
        limit: 100,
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
