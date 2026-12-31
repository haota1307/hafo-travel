import { validateSync } from 'class-validator';

import { AppConfiguration } from '../src/lib/app.config';
import { GRPC_SERVICES, grpcOptions } from '../src/lib/grpc.config';
import { KafkaConfiguration } from '../src/lib/kafka.config';
import { MongoConfig } from '../src/lib/mongo.config';
import { RedisConfiguration } from '../src/lib/redis.config';
import { TypeOrmConfiguration } from '../src/lib/type-orm.config';

describe('Numeric configuration', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uses defaults for empty values and keeps explicit zero timeouts and retries', () => {
    jest.replaceProperty(process, 'env', {
      PORT: '',
      TYPEORM_PORT: '',
      MONGO_CONNECT_TIMEOUT_MS: '0',
      MONGO_SOCKET_TIMEOUT_MS: '',
      KAFKA_RETRIES: '0',
    });

    expect(new AppConfiguration().PORT).toBe(3300);
    expect(new TypeOrmConfiguration({ DATABASE: 'test' }).PORT).toBe(5432);
    const mongo = new MongoConfig({ DB_NAME: 'test' });

    expect(mongo.CONNECT_TIMEOUT_MS).toBe(0);
    expect(mongo.SOCKET_TIMEOUT_MS).toBe(360_000);
    expect(validateSync(mongo)).toEqual([]);
    expect(new KafkaConfiguration({ clientId: 'test' }).retry.retries).toBe(0);
  });

  it('prefers explicit connection settings over environment values', () => {
    jest.replaceProperty(process, 'env', {
      REDIS_PORT: 'invalid',
      TYPEORM_PORT: 'invalid',
      MONGO_SOCKET_TIMEOUT_MS: 'invalid',
      KAFKA_REQUEST_TIMEOUT: 'invalid',
      AI_AGENT_SERVICE_PORT: 'invalid',
    });

    expect(new RedisConfiguration({ PORT: 1 }).PORT).toBe(1);
    expect(
      new TypeOrmConfiguration({ DATABASE: 'test', PORT: 65535 }).PORT,
    ).toBe(65535);
    expect(
      new MongoConfig({ DB_NAME: 'test', SOCKET_TIMEOUT_MS: 0 })
        .SOCKET_TIMEOUT_MS,
    ).toBe(0);
    expect(
      new KafkaConfiguration({ clientId: 'test', requestTimeout: 1 })
        .requestTimeout,
    ).toBe(1);
    expect(
      grpcOptions(GRPC_SERVICES.AI_AGENT_SERVICE, { port: 5106 }).options.url,
    ).toBe('localhost:5106');
  });

  it.each(['0', '65536', '1.2', 'abc'])('rejects invalid port %s', (value) => {
    jest.replaceProperty(process, 'env', {
      PORT: value,
      REDIS_PORT: value,
      TYPEORM_PORT: value,
      AI_AGENT_SERVICE_PORT: value,
    });

    for (const config of [
      new AppConfiguration(),
      new RedisConfiguration(),
      new TypeOrmConfiguration({ DATABASE: 'test' }),
    ]) {
      expect(validateSync(config).map((error) => error.property)).toEqual([
        'PORT',
      ]);
    }

    expect(() => grpcOptions(GRPC_SERVICES.AI_AGENT_SERVICE)).toThrow(
      'AI_AGENT_SERVICE_PORT',
    );
  });

  it('rejects unsafe integers and zero when a positive duration is required', () => {
    jest.replaceProperty(process, 'env', {
      MONGO_POOL_SIZE: String(Number.MAX_SAFE_INTEGER + 1),
      KAFKA_INITIAL_RETRY_TIME: '0',
    });

    expect(
      validateSync(new MongoConfig({ DB_NAME: 'test' })).map(
        (error) => error.property,
      ),
    ).toEqual(['POOL_SIZE']);
    expect(() => new KafkaConfiguration({ clientId: 'test' })).toThrow(
      'KAFKA_INITIAL_RETRY_TIME',
    );
  });
});
