import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { createConnection, type Connection } from 'mongoose';
import { DataSource } from 'typeorm';

import {
  MongoSagaOrchestrationRepository,
  PostgresSagaOrchestrationRepository,
  SagaOrchestrationModule,
  type SagaOrchestrationModuleOptions,
  SagaOrchestrationService,
  SagaOrchestrationWorker,
} from '@common/saga-orchestration';

class SagaFixture {
  private readonly modules = new Set<TestingModule>();
  private readonly name = `saga_test_${randomUUID().replaceAll('-', '')}`;
  database: DataSource | Connection;
  private repository:
    PostgresSagaOrchestrationRepository | MongoSagaOrchestrationRepository;

  async prepare(engine: string, url: string) {
    if (engine === 'postgres') {
      const source = new DataSource({
        type: 'postgres',
        url,
        extra: { options: `-c search_path=${this.name}` },
      });

      this.database = await source.initialize();
      await source.query(`CREATE SCHEMA "${this.name}"`);
      this.repository = new PostgresSagaOrchestrationRepository(source);
    } else {
      this.database = await createConnection(url, {
        dbName: this.name,
      }).asPromise();
      this.repository = new MongoSagaOrchestrationRepository(this.database);
    }

    await this.repository.install();
  }

  async withRunLock(id: string, work: () => Promise<void>) {
    const { database } = this;

    if (database instanceof DataSource) {
      return database.transaction(async (manager) => {
        await manager.query(
          'SELECT id FROM saga_runs WHERE id = $1 FOR UPDATE',
          [id],
        );

        await work();
      });
    }

    return database.transaction(async (session) => {
      await database
        .collection('saga_runs')
        .updateOne({ id }, { $inc: { revision: 1 } }, { session });

      await work();
      await session.abortTransaction();
    });
  }

  async open(options: Omit<SagaOrchestrationModuleOptions, 'repository'>) {
    const app = await Test.createTestingModule({
      imports: [
        SagaOrchestrationModule.forRoot({
          ...options,
          repository: this.repository,
        }),
      ],
    }).compile();

    this.modules.add(app);
    await app.init();

    return {
      saga: app.get(SagaOrchestrationService),
      worker: app.get(SagaOrchestrationWorker),
    };
  }

  async close() {
    for (const app of this.modules) {
      await app.close();
      this.modules.delete(app);
    }
  }

  async dispose() {
    await this.close();

    if (this.database instanceof DataSource) {
      try {
        await this.database.query(`DROP SCHEMA "${this.name}" CASCADE`);
      } finally {
        await this.database.destroy();
      }
    } else if (this.database) {
      try {
        await this.database.dropDatabase();
      } finally {
        await this.database.close();
      }
    }
  }
}

export function describeSaga(
  name: string,
  suite: (fixture: SagaFixture) => void,
) {
  const urls = {
    postgres: process.env['SAGA_TEST_POSTGRES_URL'],
    mongo: process.env['SAGA_TEST_MONGO_URL'],
  };

  for (const [engine, url] of Object.entries(urls)) {
    const describeDatabase = url ? describe : describe.skip;

    describeDatabase(`${name} (${engine})`, () => {
      const fixture = new SagaFixture();

      beforeEach(() => fixture.prepare(engine, url ?? ''));
      afterEach(() => fixture.dispose());
      suite(fixture);
    });
  }
}
