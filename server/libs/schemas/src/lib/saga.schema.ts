import {
  SAGA_STATUS,
  type SAGA_STEP_STATUS,
} from '@common/constants/enum/saga.enum';

export const terminalStatuses: readonly SagaInstance['status'][] = [
  SAGA_STATUS.SUCCEEDED,
  SAGA_STATUS.FAILED,
  SAGA_STATUS.COMPENSATED,
];

export interface SagaSignalTrace {
  step: string;
  signalId: string;
  status: 'succeeded' | 'rejected';
  fingerprint: string;
  reason: 'late' | 'conflict';
  receivedAt: number;
}

interface CommandProgress {
  attempts?: number;
  deadlineAt?: number;
  unknownReason?: 'response_lost' | 'signal_timeout' | 'lease_expired';
  error?: 'transient' | 'rejected' | 'expired';
}

export interface SagaStepTransition {
  at: number;
  attempt: number;
  direction: 'execute' | 'compensate';
  status: SagaStepData['status'];
  error?: CommandProgress['unknownReason'] | CommandProgress['error'];
}

export interface SagaCompensationProgress extends CommandProgress {
  status: Exclude<`${SAGA_STEP_STATUS}`, 'skipped'>;
  signalTokenFingerprint?: string;
  signalId?: string;
}

export interface SagaStepData extends CommandProgress {
  name: string;
  history?: SagaStepTransition[];
  signalId?: string;
  signalTokenFingerprint?: string;
  status: `${SAGA_STEP_STATUS}`;
  compensation?: SagaCompensationProgress;
  result?: unknown;
}

export interface SagaInterventionRequest {
  runId: string;
  step: string;
  revision: number;
  actor: string;
  reason: string;
}

export interface SagaIntervention extends Omit<
  SagaInterventionRequest,
  'runId'
> {
  at: number;
  action: 'retry' | 'retryCompensation' | 'verify' | 'confirm';
  direction: 'execute' | 'compensate';
  outcome?: 'succeeded' | 'failed' | 'scheduled' | 'unknown';
  evidence?: string;
}

export interface SagaInstance {
  id: string;
  startedAt: number;
  updatedAt: number;
  references: string[];
  groupKey?: string;
  parentId?: string;
  childKey?: string;
  childCount?: number;
  pendingChildren?: number;
  startScope?: string;
  inputFingerprint?: string;
  interventions?: SagaIntervention[];
  name: string;
  version: number;
  input: unknown;
  revision: number;
  expiresAt?: number;
  dueAt: number | null;
  status: `${SAGA_STATUS}`;
  steps: SagaStepData[];
  signalTraces?: SagaSignalTrace[];
  result?: unknown;
}
