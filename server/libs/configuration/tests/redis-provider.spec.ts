import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';

import { RedisProvider } from '../src/lib/redis.config';
import { ThrottlerProvider } from '../src/lib/throttler.config';

describe('RedisProvider', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates and closes the Redis client used for throttling', async () => {
    const config = new ConfigService({
      REDIS_CONFIG: { HOST: '127.0.0.1', PORT: 6379 },
    });
    jest.spyOn(Redis.prototype, 'connect').mockResolvedValue(undefined);
    const createClient = jest.spyOn(RedisProvider.prototype, 'createClient');
    const disconnect = jest.spyOn(Redis.prototype, 'disconnect');
    const module = await Test.createTestingModule({
      imports: [ThrottlerProvider],
    })
      .overrideProvider(ConfigService)
      .useValue(config)
      .compile();

    try {
      const provider = module.get(RedisProvider);
      expect(createClient).toHaveBeenCalledTimes(1);
      expect(createClient).toHaveBeenCalledWith();
      expect(createClient.mock.contexts[0]).toBe(provider);
    } finally {
      await module.close();
    }

    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
