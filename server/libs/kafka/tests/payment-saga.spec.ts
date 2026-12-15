import { ok } from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import {
  KafkaEvent,
  type KafkaMessageContext,
  KafkaNonRetryableError,
  KafkaService,
} from '@common/kafka';
import {
  PostgresSagaOrchestrationRepository,
  SagaOrchestrationModule,
  SagaOrchestrationService,
  SagaOrchestrationWorker,
  type SagaSequence,
  WAIT_FOR_SIGNAL,
} from '@common/saga-orchestration';

import { KafkaFixture, waitForKafka } from './kafka-fixture';
import {
  type CapturePaymentDto,
  type CaptureResultDto,
  PaymentExample,
} from './payment-example';

type Booking = SagaSequence<
  { bookingId: string; seat: string; amount: number },
  [['hold', string], ['capture', { commandKey: string }]]
>;

const booking = { bookingId: 'booking-42', seat: 'A1', amount: 150000 };
const postgresUrl = process.env['SAGA_TEST_POSTGRES_URL'];
const describePostgres = postgresUrl ? describe : describe.skip;

describePostgres('Booking Saga over Kafka (PostgreSQL)', () => {
  let fixture: KafkaFixture;
  let payment: PaymentExample;
  let database: DataSource;
  let repository: PostgresSagaOrchestrationRepository;
  let schema: string;
  let now: number;

  beforeEach(async () => {
    now = 100;
    fixture = new KafkaFixture();
    payment = new PaymentExample(fixture);
    schema = `saga_test_${randomUUID().replaceAll('-', '')}`;
    database = new DataSource({
      type: 'postgres',
      url: postgresUrl,
      extra: { options: `-c search_path=${schema}` },
    });

    await database.initialize();
    await database.query(`CREATE SCHEMA "${schema}"`);
    repository = new PostgresSagaOrchestrationRepository(database);
    await repository.install();
    await payment.createTopics();
  });

  afterEach(async () => {
    try {
      await fixture.close();
    } finally {
      if (database.isInitialized) {
        try {
          await database.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
        } finally {
          await database.destroy();
        }
      }
    }
  });

  async function startBooking(acceptEarlyResult = false) {
    const reservations = new Set<string>();
    const operations: string[] = [];
    const commands = new Map<string, CapturePaymentDto>();
    const signals: {
      payload: CaptureResultDto;
      context: KafkaMessageContext;
      statusBefore?: string;
      accepted: boolean;
    }[] = [];

    const definition: Booking = {
      name: 'booking',
      version: 1,
      steps: [
        {
          name: 'hold',
          timeoutMs: 1000,
          onUnknown: 'reconcile',
          async execute({ input }) {
            reservations.add(input.seat);
            operations.push(`hold ${input.seat}`);

            return input.seat;
          },
          compensate: {
            timeoutMs: 1000,
            async execute({ result }) {
              reservations.delete(result);
              operations.push(`release ${result}`);
            },
          },
        },
        {
          name: 'capture',
          timeoutMs: 60_000,
          onUnknown: 'reconcile',
          async execute({
            input: { bookingId, amount },
            runId,
            commandKey,
            signalToken,
          }) {
            const command = {
              bookingId,
              amount,
              commandKey,
              saga: { runId, step: 'capture', signalToken },
            };
            commands.set(commandKey, command);

            await kafka.sendCommand(payment.commandTopic, command, {
              key: bookingId,
              messageId: commandKey,
              correlationId: runId,
            });

            if (acceptEarlyResult) {
              await waitForKafka(() => signals.length > 0);
            }

            return WAIT_FOR_SIGNAL;
          },
        },
      ],
    };

    @Injectable()
    class BookingPaymentResults {
      constructor(private readonly saga: SagaOrchestrationService) {}

      @KafkaEvent(payment.resultTopic)
      async receive(payload: CaptureResultDto, context: KafkaMessageContext) {
        const { bookingId, commandKey, saga } = payload;
        const command = commands.get(commandKey);

        if (
          !saga ||
          !command?.saga ||
          bookingId !== context.key ||
          bookingId !== command.bookingId ||
          payload.amount !== command.amount ||
          saga.runId !== command.saga.runId ||
          saga.step !== command.saga.step ||
          saga.signalToken !== command.saga.signalToken
        ) {
          throw new KafkaNonRetryableError(
            'Payment result does not match the Saga command',
          );
        }

        const run = await this.saga.inspect(saga.runId);
        const signal = {
          ...saga,
          signalId: context.metadata.messageId,
        };
        const accepted = await this.saga.signal(
          payload.outcome === 'captured'
            ? { ...signal, status: 'succeeded', result: { commandKey } }
            : { ...signal, status: 'rejected' },
        );

        signals.push({
          payload,
          context,
          statusBefore: run?.steps.find(({ name }) => name === saga.step)
            ?.status,
          accepted,
        });
      }
    }

    const app = await fixture.startApp(
      [BookingPaymentResults],
      { groupId: fixture.groupId('booking') },
      [
        SagaOrchestrationModule.forRoot({
          repository,
          definitions: [definition],
          now: () => now,
        }),
      ],
    );
    const kafka = app.get(KafkaService);
    const saga = app.get(SagaOrchestrationService);
    const worker = app.get(SagaOrchestrationWorker);
    const runId = await saga.start(definition, booking);

    await worker.runDue();
    await worker.runDue();

    return { kafka, saga, worker, runId, reservations, operations, signals };
  }

  it('accepts an early receipt and keeps the reservation on success', async () => {
    await payment.startPayment();
    const { saga, worker, runId, reservations, operations, signals } =
      await startBooking(true);
    const commandKey = payment.deliveries[0].metadata.messageId;

    await worker.runDue();

    expect(signals).toEqual([
      expect.objectContaining({
        payload: {
          bookingId: 'booking-42',
          amount: 150000,
          commandKey,
          outcome: 'captured',
          saga: { runId, step: 'capture', signalToken: expect.any(String) },
        },
        context: expect.objectContaining({
          metadata: expect.objectContaining({
            correlationId: runId,
            causationId: commandKey,
          }),
        }),
        statusBefore: 'running',
        accepted: true,
      }),
    ]);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'succeeded',
      result: { commandKey },
      steps: [
        { name: 'hold', status: 'succeeded', attempts: 1 },
        { name: 'capture', status: 'succeeded', attempts: 1 },
      ],
    });
    expect([...reservations]).toEqual(['A1']);
    expect(operations).toEqual(['hold A1']);
    expect(payment.gateway.charges).toEqual([commandKey]);
    expect(payment.gateway.attempts).toEqual([commandKey]);
  });

  it('releases the reservation once for a decline and records conflicting redelivery', async () => {
    payment.gateway.outcome = 'declined';
    const { kafka, saga, worker, runId, reservations, operations, signals } =
      await startBooking();
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'waiting',
      steps: [{ status: 'succeeded' }, { status: 'waiting', attempts: 1 }],
    });

    await payment.startPayment();
    await waitForKafka(() => signals.length === 1);
    await worker.runDue();

    const [
      {
        payload,
        context: { key, metadata },
      },
    ] = signals;
    const commandKey = payment.deliveries[0].metadata.messageId;
    const delivery = { key, messageId: metadata.messageId };
    const conflicting: CaptureResultDto = { ...payload, outcome: 'captured' };

    await kafka.publish(payment.resultTopic, payload, delivery);
    await kafka.publish(payment.resultTopic, conflicting, delivery);
    await kafka.publish(payment.resultTopic, conflicting, delivery);
    await waitForKafka(() => signals.length === 4);
    await worker.runDue();

    expect(signals.map(({ accepted }) => accepted)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'compensated',
      steps: [
        { status: 'succeeded', attempts: 1 },
        { status: 'failed', attempts: 1, signalId: metadata.messageId },
      ],
      signalTraces: [
        {
          step: 'capture',
          signalId: metadata.messageId,
          status: 'succeeded',
          reason: 'conflict',
        },
      ],
    });
    expect([...reservations]).toEqual([]);
    expect(operations).toEqual(['hold A1', 'release A1']);
    expect(payment.gateway.charges).toEqual([]);
    expect(payment.gateway.attempts).toEqual([commandKey]);
  });

  it('traces a result arriving at the deadline and leaves the reservation for reconciliation', async () => {
    payment.gateway.outcome = 'declined';
    const { saga, worker, runId, reservations, operations, signals } =
      await startBooking();
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'waiting',
      dueAt: 60_100,
    });

    now = 60_100;
    await payment.startPayment();
    await waitForKafka(() => signals.length === 1);
    await worker.runDue();

    const commandKey = payment.deliveries[0].metadata.messageId;

    expect(signals[0]).toMatchObject({
      statusBefore: 'waiting',
      accepted: false,
    });
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'reconciling',
      dueAt: null,
      steps: [{ status: 'succeeded' }, { status: 'reconciling', attempts: 1 }],
      signalTraces: [
        {
          step: 'capture',
          signalId: signals[0].context.metadata.messageId,
          status: 'rejected',
          reason: 'late',
          receivedAt: 60_100,
        },
      ],
    });
    expect([...reservations]).toEqual(['A1']);
    expect(operations).toEqual(['hold A1']);
    expect(payment.gateway.charges).toEqual([]);
    expect(payment.gateway.attempts).toEqual([commandKey]);
  });

  it('holds the reservation past the deadline after Payment loses its receipt', async () => {
    payment.gateway.loseReceipt = true;
    const { saga, worker, runId, reservations, operations, signals } =
      await startBooking();
    const first = await payment.startPayment();

    await waitForKafka(() => payment.gateway.charges.length === 1);
    await fixture.closeApp(first);
    payment.gateway.canReconcile = false;
    const second = await payment.startPayment();

    await waitForKafka(() => payment.gateway.lookups.length === 2);

    now = 60_100;
    await worker.runDue();

    const commandKey = payment.deliveries[0].metadata.messageId;

    expect(signals).toEqual([]);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'reconciling',
      dueAt: null,
      steps: [{ status: 'succeeded' }, { status: 'reconciling', attempts: 1 }],
    });
    expect([...reservations]).toEqual(['A1']);
    expect(operations).toEqual(['hold A1']);
    expect(payment.gateway.attempts).toEqual([commandKey]);

    await fixture.closeApp(second);
    payment.gateway.canReconcile = true;
    await payment.startPayment();
    await waitForKafka(() => signals.length === 1);

    const run = await saga.inspect(runId);
    ok(run);

    expect(signals[0]).toMatchObject({
      statusBefore: 'reconciling',
      accepted: false,
      payload: { commandKey, outcome: 'captured' },
    });
    expect(run.status).toBe('reconciling');

    await expect(
      saga.confirm({
        runId,
        revision: run.revision,
        step: 'capture',
        actor: 'operator-42',
        reason: 'Matched the original gateway receipt',
        direction: 'execute',
        outcome: 'succeeded',
        result: { commandKey },
      }),
    ).resolves.toBe(true);
    await worker.runDue();

    expect(await saga.inspect(runId)).toMatchObject({
      status: 'succeeded',
      result: { commandKey },
      steps: [{ status: 'succeeded' }, { status: 'succeeded', attempts: 1 }],
    });
    expect([...reservations]).toEqual(['A1']);
    expect(operations).toEqual(['hold A1']);
    expect(payment.deliveries.map(({ offset }) => offset)).toEqual([
      '0',
      '0',
      '0',
    ]);
    expect(payment.gateway.lookups).toEqual([
      commandKey,
      commandKey,
      commandKey,
    ]);
    expect(payment.gateway.charges).toEqual([commandKey]);
    expect(payment.gateway.attempts).toEqual([commandKey]);
  });
});
