import type { ClassConstructor } from 'class-transformer';

export type KafkaTopicKind = 'event' | 'command';

declare const topicContract: unique symbol;

export type KafkaTopic<
  Payload extends object,
  Kind extends KafkaTopicKind,
> = string & { readonly [topicContract]: { payload: Payload; kind: Kind } };

interface KafkaTopicContract {
  type: string;
  version: number;
  kind: KafkaTopicKind;
  dto: ClassConstructor<object>;
  recipientGroupId?: string;
}

const contracts = new Map<string, KafkaTopicContract>();

const topicPattern =
  /^([a-z][a-z0-9]*(?:-[a-z0-9]+)*\.(event|command)\.[a-z][a-z0-9]*(?:-[a-z0-9]+)*)\.v([1-9]\d*)$/;

export function defineKafkaTopic<
  Payload extends object,
  Kind extends KafkaTopicKind,
>(
  name: string,
  kind: Kind,
  dto: ClassConstructor<Payload>,
  ...[recipientGroupId]: Kind extends 'command'
    ? [recipientGroupId: string]
    : []
): KafkaTopic<Payload, Kind> {
  const match = topicPattern.exec(name);
  const version = Number(match?.[3]);

  if (
    !match ||
    match[0] !== name ||
    match[2] !== kind ||
    !Number.isSafeInteger(version) ||
    name.length > 249
  ) {
    throw new Error(`Invalid Kafka ${kind} topic name`);
  }

  if (
    kind === 'command' &&
    (typeof recipientGroupId !== 'string' || !recipientGroupId.trim())
  ) {
    throw new Error('Kafka command recipient groupId is required');
  }

  const existing = contracts.get(name);

  if (existing && existing.dto !== dto) {
    throw new Error(`Kafka topic "${name}" already has a different DTO`);
  }

  if (existing && existing.recipientGroupId !== recipientGroupId) {
    throw new Error(
      `Kafka topic "${name}" already has a different recipient group`,
    );
  }

  if (!existing) {
    contracts.set(name, {
      type: match[1],
      version,
      kind,
      dto,
      recipientGroupId,
    });
  }

  return name as KafkaTopic<Payload, Kind>;
}

export function getKafkaTopic(
  name: string,
  kind?: KafkaTopicKind,
): KafkaTopicContract {
  const contract = contracts.get(name);

  if (!contract) {
    throw new Error('Kafka topic has no message contract');
  }

  if (kind !== undefined && contract.kind !== kind) {
    throw new Error(
      `Kafka topic "${name}" must be ${kind === 'event' ? 'an' : 'a'} ${kind} topic`,
    );
  }

  return contract;
}
