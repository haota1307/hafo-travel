import type { Connection } from 'mongoose';
import { DataSource } from 'typeorm';

import type {
  SagaDefinition,
  SagaTransaction,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

async function reserveSeat(
  database: DataSource | Connection,
  start: (transaction: SagaTransaction) => Promise<string>,
) {
  if (database instanceof DataSource) {
    await database.query('CREATE TABLE reservations (seat text PRIMARY KEY)');

    return database.transaction(async (manager) => {
      await manager.query("INSERT INTO reservations VALUES ('A1')");

      return start(manager);
    });
  }

  const reservations = await database.createCollection('reservations');

  return database.transaction(async (session) => {
    await reservations.insertOne({ seat: 'A1' }, { session });

    return start(session);
  });
}

async function reservedSeat(database: DataSource | Connection) {
  if (database instanceof DataSource) {
    const [reservation] = await database.query<{ seat: string }[]>(
      'SELECT seat FROM reservations',
    );

    return reservation?.seat;
  }

  const reservation = await database.collection('reservations').findOne();

  return reservation?.['seat'];
}

describeSaga('transactional start', (fixture) => {
  const commands: string[] = [];
  const confirm: SagaDefinition<{ seat: string; details?: unknown }, string> = {
    name: 'confirmation',
    version: 1,
    steps: [
      {
        name: 'confirm',
        timeoutMs: 1000,
        onUnknown: 'reconcile',
        async execute({ input }) {
          commands.push(input.seat);

          return input.seat;
        },
      },
    ],
  };
  const options = { definitions: [confirm] };

  beforeEach(() => {
    commands.length = 0;
  });

  it('hides the run until commit and delivers the command after restart', async () => {
    const producer = await fixture.open(options);
    const consumer = await fixture.open(options);

    const id = await reserveSeat(fixture.database, async (transaction) => {
      const runId = await producer.saga.start(
        confirm,
        { seat: 'A1' },
        { transaction },
      );

      await consumer.worker.runDue();
      expect(await consumer.saga.inspect(runId)).toBeNull();
      expect(commands).toEqual([]);

      return runId;
    });
    await fixture.close();

    const reopened = await fixture.open(options);
    expect(await reservedSeat(fixture.database)).toBe('A1');
    expect(await reopened.saga.inspect(id)).toMatchObject({
      status: 'pending',
    });

    await reopened.worker.runDue();
    expect(commands).toEqual(['A1']);
    expect(await reopened.saga.inspect(id)).toMatchObject({
      status: 'succeeded',
    });
  });

  it('rejects an inactive transaction without starting a standalone run', async () => {
    const { saga, worker } = await fixture.open(options);
    const { database } = fixture;
    const attempt = async (transaction: SagaTransaction) => {
      await expect(
        saga.start(confirm, { seat: 'A1' }, { transaction }),
      ).rejects.toThrow(/active .*transaction/i);
    };

    if (database instanceof DataSource) {
      await attempt(database.manager);
    } else {
      await database.withSession(attempt);
    }

    await worker.runDue();
    expect(commands).toEqual([]);
  });

  it('discards the reservation and run when the caller rolls back', async () => {
    const { saga, worker } = await fixture.open(options);
    let id = '';

    await expect(
      reserveSeat(fixture.database, async (transaction) => {
        id = await saga.start(confirm, { seat: 'A1' }, { transaction });

        throw new Error('Reservation cancelled');
      }),
    ).rejects.toThrow('Reservation cancelled');

    await worker.runDue();
    expect(await reservedSeat(fixture.database)).toBeUndefined();
    expect(await saga.inspect(id)).toBeNull();
    expect(commands).toEqual([]);
  });

  it('rolls back prior writes when a run cannot be persisted', async () => {
    const { saga, worker } = await fixture.open(options);
    const invalid = { seat: 'A2', details: {} };
    invalid.details = invalid;
    let id = '';

    await expect(
      reserveSeat(fixture.database, async (transaction) => {
        id = await saga.start(confirm, { seat: 'A1' }, { transaction });

        return saga.start(confirm, invalid, { transaction });
      }),
    ).rejects.toThrow(/circular|cyclic/i);

    await worker.runDue();
    expect(await reservedSeat(fixture.database)).toBeUndefined();
    expect(await saga.inspect(id)).toBeNull();
    expect(commands).toEqual([]);
  });
});
