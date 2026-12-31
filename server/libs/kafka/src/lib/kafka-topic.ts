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

const maxTopicLength = 249;
const topicSegment = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

function parseTopicName(name: string, kind: KafkaTopicKind) {
  if (typeof name !== 'string' || name.length > maxTopicLength) {
    return undefined;
  }

  const parts = name.split('.');
  const [domain, topicKind, action, versionTag] = parts;

  if (
    parts.length !== 4 ||
    (topicKind !== 'event' && topicKind !== 'command') ||
    topicKind !== kind ||
    !topicSegment.test(domain) ||
    !topicSegment.test(action) ||
    !/^v[1-9]\d*$/.test(versionTag)
  ) {
    return undefined;
  }

  const version = Number(versionTag.slice(1));

  if (!Number.isSafeInteger(version)) {
    return undefined;
  }

  return { type: `${domain}.${kind}.${action}`, version };
}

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
  const parsed = parseTopicName(name, kind);

  if (!parsed) {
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
      ...parsed,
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
