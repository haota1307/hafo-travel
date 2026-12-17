import {
  isRecoverableKafkaFailure,
  kafkaConnectionFailure,
  type KafkaConnectionFailure,
} from './kafka-connection.error';
import { logKafka } from './kafka-logging';
import type { KafkaModuleOptions } from './kafka.options';

export class KafkaConnection {
  private reconnectTimer?: NodeJS.Timeout;
  private operation?: Promise<void>;
  private stopped = false;
  private connected = false;
  private failureVersion = 0;
  private failure?: KafkaConnectionFailure;
  private retryDelay: number;

  constructor(
    private readonly options: KafkaModuleOptions,
    private readonly connect: () => Promise<void>,
    private readonly context: {
      role: 'producer' | 'consumer';
      groupId?: string;
    },
    private readonly probe?: () => Promise<void>,
  ) {
    this.retryDelay = this.options.retry?.initialRetryTime ?? 300;
  }

  get healthy(): boolean {
    return this.connected && !this.stopped;
  }

  get error(): KafkaConnectionFailure | undefined {
    return this.failure;
  }

  async start(): Promise<void> {
    await this.attempt();

    if (
      this.failure &&
      (this.options.required || !isRecoverableKafkaFailure(this.failure))
    ) {
      this.stop();
      throw this.failure;
    }
  }

  reportFailure(error: unknown): void {
    if (
      this.stopped ||
      (this.failure && !isRecoverableKafkaFailure(this.failure))
    ) {
      return;
    }

    const failure = kafkaConnectionFailure(error);

    if (
      this.connected ||
      (isRecoverableKafkaFailure(failure) &&
        this.failure?.kind !== failure.kind)
    ) {
      logKafka('error', 'connection', 'disconnected', {
        ...this.context,
        errorCode: failure.kind,
      });
    }

    this.connected = false;
    this.failure = failure;
    this.failureVersion += 1;

    this.schedule();
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
  }

  async waitForOperation(): Promise<void> {
    await this.operation;
  }

  private async attempt(): Promise<void> {
    const version = this.failureVersion;
    const started = performance.now();

    this.operation = (async () => {
      try {
        if (this.connected) {
          await this.probe?.();

          return;
        }

        await this.connect();

        if (this.failure && !this.stopped) {
          await this.probe?.();
        }

        if (this.stopped || this.failureVersion !== version) {
          return;
        }

        logKafka(
          'log',
          'connection',
          this.failure ? 'reconnected' : 'connected',
          {
            ...this.context,
            durationMs: performance.now() - started,
          },
        );

        this.connected = true;
        this.failure = undefined;
        this.retryDelay = this.options.retry?.initialRetryTime ?? 300;
      } catch (error) {
        this.reportFailure(error);
      }
    })();

    try {
      await this.operation;
    } finally {
      this.operation = undefined;
      this.schedule();
    }
  }

  private schedule(): void {
    if (this.stopped || this.operation) {
      return;
    }

    clearTimeout(this.reconnectTimer);

    if (this.connected) {
      if (this.probe) {
        this.reconnectTimer = setTimeout(() => void this.attempt(), 1000);
        this.reconnectTimer.unref();
      }

      return;
    }

    if (!this.failure || !isRecoverableKafkaFailure(this.failure)) {
      return;
    }

    const maxRetryTime = this.options.retry?.maxRetryTime ?? 30000;
    const wait = Math.min(
      Math.ceil(this.retryDelay * (0.8 + Math.random() * 0.4)),
      maxRetryTime,
    );
    this.retryDelay = Math.min(this.retryDelay * 2, maxRetryTime);

    this.reconnectTimer = setTimeout(() => void this.attempt(), wait);
    this.reconnectTimer.unref();
  }
}
