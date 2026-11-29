import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';

import { AuthorizationCacheModule } from '../src/lib/authorization-cache.config';
import { RedisProvider } from '../src/lib/redis.config';
import { ThrottlerProvider } from '../src/lib/throttler.config';

describe('RedisProvider', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates and closes clients for both Redis consumers in the same module tree', async () => {
    const config = new ConfigService({
      REDIS_CONFIG: { HOST: '127.0.0.1', PORT: 6379, TTL: 60 },
    });
    jest.spyOn(Redis.prototype, 'connect').mockResolvedValue(undefined);
    const createClient = jest.spyOn(RedisProvider.prototype, 'createClient');
    const disconnect = jest.spyOn(Redis.prototype, 'disconnect');
    const module = await Test.createTestingModule({
      imports: [AuthorizationCacheModule, ThrottlerProvider],
    })
      .overrideProvider(ConfigService)
      .useValue(config)
      .compile();

    try {
      const provider = module.get(RedisProvider);
      expect(createClient).toHaveBeenCalledTimes(2);
      expect(createClient).toHaveBeenCalledWith({
        maxRetriesPerRequest: 1,
        commandTimeout: 1500,
        lazyConnect: true,
      });
      expect(createClient).toHaveBeenCalledWith();
      expect(
        createClient.mock.contexts.every((owner) => owner === provider),
      ).toBe(true);
    } finally {
      await module.close();
    }

    expect(disconnect).toHaveBeenCalledTimes(2);
  });
});
