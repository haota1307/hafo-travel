import { Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';
import { Redis, type RedisOptions } from 'ioredis';

export class RedisConfiguration {
  @IsString()
  @IsNotEmpty()
  HOST: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number;

  constructor(data?: Partial<RedisConfiguration>) {
    this.HOST = data?.HOST || process.env['REDIS_HOST'] || 'localhost';
    this.PORT = data?.PORT ?? Number(process.env['REDIS_PORT'] || 6379);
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
