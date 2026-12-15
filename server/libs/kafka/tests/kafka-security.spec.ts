import { Test } from '@nestjs/testing';

import { KafkaConfiguration } from '@common/configuration/kafka.config';
import {
  KafkaModule,
  type KafkaModuleOptions,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture } from './kafka-fixture';

describe('Kafka connection security', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('accepts TLS and SASL PLAIN configured through the environment', async () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      KAFKA_ENABLED: 'true',
      KAFKA_BROKERS: 'localhost:9092',
      KAFKA_CLIENT_ID: 'legacy-client',
      KAFKA_GROUP_ID: 'legacy-group',
      KAFKA_MODE: 'PRODUCER',
      KAFKA_TLS_ENABLED: 'true',
      KAFKA_SASL_MECHANISM: 'PLAIN',
      KAFKA_SASL_USERNAME: 'example-service',
      KAFKA_SASL_PASSWORD: 'example-password',
    });

    const configuration = new KafkaConfiguration({
      clientId: 'secure-producer',
    });
    const app = await Test.createTestingModule({
      imports: [KafkaModule.forRoot(configuration)],
    }).compile();

    try {
      expect(app.get(KafkaService)).toBeDefined();
      expect(configuration.clientId).toBe('secure-producer');
      expect(configuration.groupId).toBeUndefined();
      expect(configuration.ssl).toBe(true);
      expect(configuration.sasl).toEqual({
        mechanism: 'plain',
        username: 'example-service',
        password: 'example-password',
      });
    } finally {
      await app.close();
    }
  });

  it.each(['scram-sha-256', 'scram-sha-512'] as const)(
    'accepts %s over a restricted network without TLS',
    async (mechanism) => {
      jest.replaceProperty(process, 'env', {
        ...process.env,
        KAFKA_SASL_MECHANISM: mechanism,
        KAFKA_SASL_USERNAME: 'example-service',
        KAFKA_SASL_PASSWORD: 'example-password',
      });

      const configuration = new KafkaConfiguration({
        enabled: true,
        clientId: 'secure-producer',
        mode: 'PRODUCER',
        ssl: false,
      });
      const app = await Test.createTestingModule({
        imports: [KafkaModule.forRoot(configuration)],
      }).compile();

      try {
        expect(app.get(KafkaService)).toBeDefined();
      } finally {
        await app.close();
      }
    },
  );

  it.each([
    [
      {
        ssl: true,
        sasl: { mechanism: 'plain', username: '', password: 'secret' },
      },
      'Kafka SASL requires a username and password',
    ],
    [
      {
        ssl: true,
        sasl: { mechanism: 'plain', username: 'service', password: '' },
      },
      'Kafka SASL requires a username and password',
    ],
    [
      {
        ssl: true,
        sasl: {
          mechanism: 'oauthbearer',
          oauthBearerProvider: async () => ({ value: 'token' }),
        },
      },
      'Kafka SASL mechanism must be PLAIN, SCRAM-SHA-256 or SCRAM-SHA-512',
    ],
    [
      {
        ssl: false,
        sasl: { mechanism: 'plain', username: 'service', password: 'secret' },
      },
      'Kafka SASL PLAIN requires TLS',
    ],
    [
      { ssl: { rejectUnauthorized: false } },
      'Kafka TLS requires certificate verification',
    ],
  ] satisfies [Partial<KafkaModuleOptions>, string][])(
    'rejects invalid security settings before opening a connection',
    async (options, message) => {
      await expect(
        Test.createTestingModule({
          imports: [
            KafkaModule.forRoot({
              brokers: ['localhost:9092'],
              clientId: 'secure-producer',
              mode: 'PRODUCER',
              ...options,
            }),
          ],
        }).compile(),
      ).rejects.toThrow(message);
    },
  );

  it('reports broker authentication rejection without exposing connection details', async () => {
    const fixture = new KafkaFixture();
    jest.replaceProperty(process, 'env', {
      ...process.env,
      KAFKAJS_LOG_LEVEL: 'DEBUG',
      KAFKAJS_DEBUG_PROTOCOL_BUFFERS: '1',
    });

    const logs = [
      jest.spyOn(console, 'debug').mockImplementation(() => undefined),
      jest.spyOn(console, 'log').mockImplementation(() => undefined),
      jest.spyOn(console, 'info').mockImplementation(() => undefined),
      jest.spyOn(console, 'warn').mockImplementation(() => undefined),
      jest.spyOn(console, 'error').mockImplementation(() => undefined),
    ];
    const app = await Test.createTestingModule({
      imports: [
        KafkaModule.forRoot(
          fixture.options({
            mode: 'PRODUCER',
            sasl: {
              mechanism: 'scram-sha-256',
              username: 'example-service',
              password: 'example-password',
            },
          }),
        ),
      ],
    }).compile();

    try {
      const initialized = app.init();
      await expect(initialized).rejects.toMatchObject({
        message: 'Kafka authentication failed',
        kind: 'authentication',
      });
      await expect(initialized).rejects.not.toHaveProperty('cause');
      expect(logs.flatMap((log) => log.mock.calls)).toEqual([]);
    } finally {
      await app.close();
    }
  });
});
