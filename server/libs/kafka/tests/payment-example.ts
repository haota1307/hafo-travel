import { Injectable, type INestApplicationContext } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  defineKafkaTopic,
  KafkaCommand,
  type KafkaMessageContext,
  type KafkaModuleOptions,
  KafkaNonRetryableError,
  type KafkaPublishOptions,
  KafkaService,
  type KafkaTopic,
  KafkaUnknownOutcomeError,
} from '@common/kafka';

import type { KafkaFixture } from './kafka-fixture';

class PaymentSagaLinkDto {
  @IsString()
  @IsNotEmpty()
  runId!: string;

  @IsString()
  @IsNotEmpty()
  step!: string;

  @IsString()
  @IsNotEmpty()
  signalToken!: string;
}

export class CapturePaymentDto {
  @IsString()
  @IsNotEmpty()
  bookingId!: string;

  @IsString()
  @IsNotEmpty()
  commandKey!: string;

  @IsInt()
  @Min(1)
  amount!: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PaymentSagaLinkDto)
  saga?: PaymentSagaLinkDto;
}

type PaymentOutcome = 'captured' | 'declined';

export class CaptureResultDto extends CapturePaymentDto {
  @IsIn(['captured', 'declined'])
  outcome!: PaymentOutcome;
}

class PaymentGateway {
  private readonly outcomes = new Map<string, PaymentOutcome>();

  readonly attempts: string[] = [];
  readonly charges: string[] = [];
  readonly lookups: string[] = [];
  outcome: PaymentOutcome = 'captured';
  loseReceipt = false;
  canReconcile = true;

  capture(commandKey: string): PaymentOutcome {
    this.attempts.push(commandKey);
    this.outcomes.set(commandKey, this.outcome);

    if (this.outcome === 'captured') {
      this.charges.push(commandKey);
    }

    if (this.loseReceipt) {
      throw new KafkaUnknownOutcomeError('Payment gateway receipt was lost');
    }

    return this.outcome;
  }

  lookup(commandKey: string): PaymentOutcome | undefined {
    this.lookups.push(commandKey);

    if (!this.canReconcile) {
      throw new KafkaUnknownOutcomeError('Payment gateway lookup unavailable');
    }

    return this.outcomes.get(commandKey);
  }
}

interface PaymentRecord {
  command: CapturePaymentDto;
  resultMetadata: KafkaPublishOptions;
  outcome?: PaymentOutcome;
  published: boolean;
}

export class PaymentExample {
  private readonly records = new Map<string, PaymentRecord>();
  private readonly commandKeysByMessageId = new Map<string, string>();

  readonly commandTopic: KafkaTopic<CapturePaymentDto, 'command'>;
  readonly resultTopic: KafkaTopic<CaptureResultDto, 'event'>;
  readonly paymentGroup: string;
  readonly gateway = new PaymentGateway();
  readonly deliveries: KafkaMessageContext[] = [];

  constructor(private readonly fixture: KafkaFixture) {
    this.paymentGroup = fixture.groupId('payment');
    this.commandTopic = defineKafkaTopic(
      fixture.topic('capture', 'command'),
      'command',
      CapturePaymentDto,
      this.paymentGroup,
    );
    this.resultTopic = defineKafkaTopic(
      fixture.topic('capture-result'),
      'event',
      CaptureResultDto,
    );
  }

  async createTopics(): Promise<void> {
    await this.fixture.createTopic(this.commandTopic);
    await this.fixture.createTopic(this.resultTopic);
  }

  startPayment(
    options: Partial<KafkaModuleOptions> = {},
  ): Promise<INestApplicationContext> {
    const { commandTopic } = this;
    const captureAndPublish = this.captureAndPublish.bind(this);

    @Injectable()
    class Payment {
      constructor(private readonly kafka: KafkaService) {}

      @KafkaCommand(commandTopic, { failurePolicy: 'PAUSE_PARTITION' })
      async capture(
        command: CapturePaymentDto,
        context: KafkaMessageContext,
      ): Promise<void> {
        await captureAndPublish(this.kafka, command, context);
      }
    }

    return this.fixture.startApp([Payment], {
      ...options,
      mode: 'BOTH',
      groupId: this.paymentGroup,
    });
  }

  private async captureAndPublish(
    kafka: KafkaService,
    command: CapturePaymentDto,
    context: KafkaMessageContext,
  ): Promise<void> {
    this.deliveries.push(context);
    const { bookingId, amount, commandKey, saga } = command;
    const { key, metadata } = context;
    const { messageId, processId, correlationId } = metadata;
    const previousKey = this.commandKeysByMessageId.get(messageId);
    const previous = this.records.get(commandKey);

    if (
      key !== bookingId ||
      (previousKey !== undefined && previousKey !== commandKey) ||
      (previous &&
        (previous.command.bookingId !== bookingId ||
          previous.command.amount !== amount ||
          previous.command.saga?.runId !== saga?.runId ||
          previous.command.saga?.step !== saga?.step))
    ) {
      throw new KafkaNonRetryableError('Conflicting payment command');
    }

    this.commandKeysByMessageId.set(messageId, commandKey);

    if (previous?.published) {
      return;
    }

    const record = previous ?? {
      command,
      resultMetadata: {
        key,
        messageId: `capture-result:${messageId}`,
        processId,
        correlationId,
        causationId: messageId,
      },
      published: false,
    };
    this.records.set(commandKey, record);

    record.outcome ??=
      this.gateway.lookup(commandKey) ?? this.gateway.capture(commandKey);

    await kafka.publish(
      this.resultTopic,
      { ...record.command, outcome: record.outcome },
      record.resultMetadata,
    );
    record.published = true;
  }
}
