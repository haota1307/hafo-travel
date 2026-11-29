import { Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { IsNotEmpty, IsNumber, IsString } from 'class-validator';
import { Redis, type RedisOptions } from 'ioredis';

import { envNumber } from '@common/utils/env-number.util';

export class RedisConfiguration {
  @IsString()
  @IsNotEmpty()
  HOST: string;

  @IsNumber()
  @IsNotEmpty()
  PORT: number;

  @IsNumber()
  @IsNotEmpty()
  TTL: number;

  constructor(data?: Partial<RedisConfiguration>) {
    this.HOST = data?.HOST || process.env['REDIS_HOST'] || 'localhost';
    this.PORT = envNumber('REDIS_PORT', 6379, data?.PORT, 1, 65535);
    this.TTL = envNumber('REDIS_TTL', 3600, data?.TTL);
  }
}

@Injectable()
export class RedisProvider implements OnModuleDestroy {
  private readonly clients = new Set<Redis>();

  constructor(private readonly config: ConfigService) {}

  createClient(options: Omit<RedisOptions, 'host' | 'port'> = {}) {
    const client = new Redis({
      ...options,
      host: this.config.getOrThrow<string>('REDIS_CONFIG.HOST'),
      port: this.config.getOrThrow<number>('REDIS_CONFIG.PORT'),
    });
    this.clients.add(client);

    return client;
  }

  onModuleDestroy() {
    for (const client of this.clients) {
      client.disconnect();
    }

    this.clients.clear();
  }
}

@Module({
  imports: [ConfigModule],
  providers: [RedisProvider],
  exports: [RedisProvider],
})
export class RedisModule {}
