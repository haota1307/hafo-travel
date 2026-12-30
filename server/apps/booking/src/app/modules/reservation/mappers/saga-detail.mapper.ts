import type {
  SagaDetail,
  SagaInterventionTarget,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { SagaDefinition, SagaInstance } from '@common/saga-orchestration';

const paymentSteps = new Set([
  'createPayment',
  'closePayments',
  'settleTransfer',
  'syncRefund',
  'syncBookingLimits',
  'closeDepartureCollections',
]);

function bookingId(run: SagaInstance) {
  const input = run.input as {
    bookingId?: string;
    event?: { referenceId?: string };
  };

  return run.name === 'BookingPaymentSettlementSaga'
    ? input.event?.referenceId
    : input.bookingId;
}

export function publicReason(reason: string) {
  return reason
    .replace(/https?:\/\/\S+|\S+@\S+|(?:\+?\d[ .()-]*){8,}/gi, '***')
    .replace(/\p{Cc}/gu, ' ')
    .trim()
    .slice(0, 500);
}

export function sagaDetail(
  run: SagaInstance,
  children: SagaInstance[],
  includeBooking: boolean,
): SagaDetail {
  return {
    id: run.id,
    name: run.name,
    status: run.status,
    references: run.references ?? [],
    revision: run.revision,
    startedAt: new Date(run.startedAt).toISOString(),
    updatedAt: new Date(run.updatedAt).toISOString(),
    bookingId: includeBooking ? bookingId(run) : undefined,
    parentId: run.parentId,
    children: children.map(({ id, status, references, childKey }) => ({
      id,
      status,
      references,
      bookingId: includeBooking ? childKey : undefined,
    })),
    steps: run.steps.map(
      ({ name, status, attempts, compensation, history }) => ({
        name,
        service: paymentSteps.has(name) ? 'Payment' : 'Booking',
        status,
        attempts: attempts ?? 0,
        compensationStatus: compensation?.status,
        compensationAttempts: compensation?.attempts,
        history: (history ?? []).map(
          ({ at, direction, status, attempt, error }) => ({
            at: new Date(at).toISOString(),
            direction,
            status,
            attempt,
            error,
          }),
        ),
      }),
    ),
    signalTraces: (run.signalTraces ?? []).map(
      ({ step, reason, status, receivedAt }) => ({
        step,
        reason,
        status,
        receivedAt: new Date(receivedAt).toISOString(),
      }),
    ),
    interventions: (run.interventions ?? []).map(
      ({ at, actor, reason, step, direction, action, outcome }) => ({
        at: new Date(at).toISOString(),
        actor,
        reason: publicReason(reason),
        step,
        direction,
        action,
        outcome,
      }),
    ),
  };
}

export function interventionTarget(
  run: SagaInstance,
  definitions: readonly SagaDefinition[],
): SagaInterventionTarget | undefined {
  const definition = definitions.find(
    ({ name, version }) => name === run.name && version === run.version,
  );

  if (!definition) {
    return;
  }

  for (const [index, progress] of run.steps.entries()) {
    const command = definition.steps[index];
    const step = progress.name;

    if (command?.name !== step) {
      return;
    }
    if (
      run.status === 'reconciling' &&
      ((step === 'createPayment' && progress.status === 'reconciling') ||
        (step === 'settleTransfer' &&
          progress.compensation?.status === 'reconciling'))
    ) {
      const direction = step === 'createPayment' ? 'execute' : 'compensate';
      const previous = run.interventions?.at(-1);
      const outcome =
        previous?.action === 'verify' &&
        previous.step === step &&
        previous.direction === direction &&
        previous.revision + 1 === run.revision &&
        (previous.outcome === 'succeeded' || previous.outcome === 'failed')
          ? previous.outcome
          : undefined;

      return { step, direction, action: 'verify', outcome };
    }
    if (
      run.status === 'compensation_failed' &&
      progress.compensation?.status === 'failed' &&
      command.compensate?.retry?.safe &&
      command.compensate.retry.manual
    ) {
      return { step, direction: 'compensate', action: 'retry' };
    }
    if (
      run.status === 'reconciling' &&
      progress.status === 'reconciling' &&
      command.retry?.safe &&
      command.retry.manual &&
      command.onUnknown === 'resend'
    ) {
      return { step, direction: 'execute', action: 'retry' };
    }
  }

  return;
}
