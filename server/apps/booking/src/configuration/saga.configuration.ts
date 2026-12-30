import { Injectable } from '@nestjs/common';

import { RPC_TIMEOUT_MS } from '@common/utils/rpc.util';

function positiveInteger(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);

  if (!Number.isSafeInteger(value) || value < 1 || value > 2_147_483_647) {
    throw new Error(`Invalid ${name}`);
  }

  return value;
}

@Injectable()
export class BookingSagaConfiguration {
  readonly pollIntervalMs = positiveInteger(
    'BOOKING_SAGA_POLL_INTERVAL_MS',
    1000,
  );
  readonly batchSize = positiveInteger('BOOKING_SAGA_BATCH_SIZE', 50);
  readonly concurrency = positiveInteger('BOOKING_SAGA_CONCURRENCY', 10);
  readonly groupConcurrency = positiveInteger(
    'BOOKING_SAGA_GROUP_CONCURRENCY',
    5,
  );
  readonly retentionMs =
    positiveInteger('BOOKING_SAGA_RETENTION_DAYS', 90) * 86_400_000;
  readonly syncAttempts = positiveInteger('BOOKING_SAGA_SYNC_ATTEMPTS', 10);
  readonly maxRetryDelayMs = positiveInteger(
    'BOOKING_SAGA_MAX_RETRY_DELAY_MS',
    60_000,
  );
  readonly compensationAttempts = positiveInteger(
    'BOOKING_SAGA_COMPENSATION_ATTEMPTS',
    5,
  );
  readonly leaseMs = positiveInteger('BOOKING_SAGA_LEASE_MS', 30_000);
  readonly grpcTimeoutMs = positiveInteger(
    'BOOKING_SAGA_GRPC_TIMEOUT_MS',
    RPC_TIMEOUT_MS,
  );
}
