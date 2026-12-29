import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

import type { TypeOrmConfiguration } from '@common/configuration/type-orm.config';

@Injectable()
export class InboxDatabase implements OnModuleDestroy {
  private connection?: Promise<DataSource>;

  constructor(private readonly config: ConfigService) {}

  connect() {
    if (!this.connection) {
      const { HOST, PORT, USERNAME, PASSWORD, DATABASE } =
        this.config.getOrThrow<TypeOrmConfiguration>('TYPEORM_CONFIG');

      this.connection = new DataSource({
        type: 'postgres',
        host: HOST,
        port: PORT,
        username: USERNAME,
        password: PASSWORD,
        database: DATABASE,
        synchronize: false,
      })
        .initialize()
        .catch((error: unknown) => {
          this.connection = undefined;
          throw error;
        });
    }

    return this.connection;
  }

  async onModuleDestroy() {
    const connection = await this.connection?.catch(() => undefined);

    if (connection?.isInitialized) {
      await connection.destroy();
    }
  }
}
