import type { SagaDefinition } from '@common/interfaces/saga/saga-step.interface';

export function findDefinition(
  definitions: readonly SagaDefinition[],
  key: Pick<SagaDefinition, 'name' | 'version'>,
) {
  return definitions.find(
    ({ name, version }) => name === key.name && version === key.version,
  );
}

export class SagaRejectedError extends Error {}

export class SagaTransientError extends Error {}
