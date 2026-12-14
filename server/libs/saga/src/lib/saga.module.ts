import { type DynamicModule, Module } from '@nestjs/common';

import type { SagaCommandPolicy } from './saga-definition';
import { type SagaModuleOptions, SagaService } from './saga.service';
import { SagaWorker } from './saga.worker';

function validatePolicy({ timeoutMs, retry }: SagaCommandPolicy, key: string) {
  const maxAttempts = retry?.maxAttempts;

  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) {
    throw new Error(`Invalid timeoutMs for ${key}`);
  }
  if (
    maxAttempts !== undefined &&
    (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1)
  ) {
    throw new Error(`Invalid maxAttempts for ${key}`);
  }
}

@Module({})
export class SagaModule {
  static register(options: SagaModuleOptions): DynamicModule {
    const keys = new Set<string>();
    const { leaseMs } = options;

    if (
      leaseMs !== undefined &&
      (!Number.isInteger(leaseMs) || leaseMs < 1 || leaseMs > 2 ** 31 - 1)
    ) {
      throw new Error('Invalid saga leaseMs');
    }

    for (const { name, version, steps, retentionMs } of options.definitions) {
      const key = `${name}:${version}`;

      if (
        retentionMs !== undefined &&
        (!Number.isSafeInteger(retentionMs) || retentionMs < 1)
      ) {
        throw new Error(`Invalid retentionMs for ${key}`);
      }
      if (keys.has(key)) {
        throw new Error(`Duplicate saga definition: ${key}`);
      }

      if (new Set(steps.map((step) => step.name)).size !== steps.length) {
        throw new Error(`Duplicate saga step in ${key}`);
      }

      for (const step of steps) {
        const label = `${key} step ${step.name}`;

        validatePolicy(step, label);

        if (step.compensate) {
          validatePolicy(step.compensate, `${label} compensation`);
        }
      }

      keys.add(key);
    }

    return {
      module: SagaModule,
      providers: [
        { provide: SagaService, useFactory: () => new SagaService(options) },
        { provide: SagaWorker, useFactory: () => new SagaWorker(options) },
      ],
      exports: [SagaService, SagaWorker],
    };
  }
}
