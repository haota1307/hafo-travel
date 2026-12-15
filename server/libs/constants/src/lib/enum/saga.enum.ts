export enum SAGA_STATUS {
  PENDING = 'pending',
  RUNNING = 'running',
  WAITING = 'waiting',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
  RECONCILING = 'reconciling',
  COMPENSATING = 'compensating',
  COMPENSATED = 'compensated',
  COMPENSATION_FAILED = 'compensation_failed',
}

export enum SAGA_STEP_STATUS {
  PENDING = 'pending',
  RUNNING = 'running',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
  RECONCILING = 'reconciling',
  VERIFYING = 'verifying',
  SKIPPED = 'skipped',
  WAITING = 'waiting',
}
