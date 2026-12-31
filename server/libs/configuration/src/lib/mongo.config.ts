import { Logger } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';
import { Connection } from 'mongoose';

export class MongoConfig {
  @IsString()
  @IsNotEmpty()
  URL: string;

  @IsString()
  @IsNotEmpty()
  DB_NAME: string;

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  POOL_SIZE: number;

  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  CONNECT_TIMEOUT_MS: number;

  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  SOCKET_TIMEOUT_MS: number;

  constructor(data: Partial<MongoConfig> & { DB_NAME: string }) {
    this.URL =
      data.URL ||
      process.env['MONGODB_URL'] ||
      'mongodb://root:password@localhost:27017/';

    this.DB_NAME = data.DB_NAME;

    this.POOL_SIZE =
      data.POOL_SIZE ?? Number(process.env['MONGO_POOL_SIZE'] || 10);
    this.CONNECT_TIMEOUT_MS =
      data.CONNECT_TIMEOUT_MS ??
      Number(process.env['MONGO_CONNECT_TIMEOUT_MS'] || 15_000);
    this.SOCKET_TIMEOUT_MS =
      data.SOCKET_TIMEOUT_MS ??
      Number(process.env['MONGO_SOCKET_TIMEOUT_MS'] || 360_000);
  }
}

export const MongoProvider = MongooseModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: async (configService: ConfigService) => ({
    uri: configService.get<string>('MONGO_CONFIG.URL'),
    dbName: configService.get<string>('MONGO_CONFIG.DB_NAME'),
    maxPoolSize: configService.get<number>('MONGO_CONFIG.POOL_SIZE'),
    connectTimeoutMS: configService.get<number>(
      'MONGO_CONFIG.CONNECT_TIMEOUT_MS',
    ),
    socketTimeoutMS: configService.get<number>(
      'MONGO_CONFIG.SOCKET_TIMEOUT_MS',
    ),
    onConnectionCreate: (connection: Connection) => {
      connection.on('connected', () => Logger.log('🟢 🟢 🟢 >> connected'));
      connection.on('open', () => Logger.log('🟢 🟢 🟢 >> open'));
      connection.on('disconnected', () => Logger.log('❌❌❌ >> disconnected'));
      connection.on('reconnected', () => Logger.log('🧡 🧡 🧡 >> reconnected'));
      connection.on('disconnecting', () =>
        Logger.log('❌❌❌ >> disconnecting'),
      );

      return connection;
    },
  }),
});
