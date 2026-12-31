import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import type {
  DepartureCashReceipt,
  DepartureObligation,
  DepartureTask,
  DepartureTaskInput,
  UpdateDepartureTaskRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  DEPARTURE_OBLIGATION_KINDS,
  DEPARTURE_COST_KINDS,
  RESTRICTED_DEPARTURE_TASK_KINDS,
} from '@common/constants/departure-operation.constants';

export function prepareTaskAssignment(
  task: DepartureTaskInput,
  index: number,
  receipts: DepartureCashReceipt[],
  remainingObligations: DepartureObligation[],
) {
  const { kind, operatorId, operatorName, dueDate, bookingId, amountVnd } =
    task;
  const content = task.content.trim();

  if (
    !content ||
    !operatorId ||
    !operatorName ||
    !dueDate ||
    content.includes('\0')
  ) {
    throw new BadRequestException('Invalid task ' + (index + 1));
  }

  const party = task.party?.trim();
  let holderId: string | undefined;

  if (DEPARTURE_COST_KINDS.includes(kind)) {
    if (
      !party ||
      party.includes('\0') ||
      (amountVnd !== undefined && amountVnd <= 0)
    ) {
      throw new BadRequestException('Invalid internal cost');
    }
  } else if (party) {
    throw new BadRequestException('Unexpected party');
  }

  if (kind === 'remittance') {
    const receipt = receipts.find(
      (item) =>
        item.transactionId === task.transactionId &&
        item.bookingId === bookingId &&
        item.amountVnd === amountVnd,
    );

    if (!receipt) {
      throw new ConflictException('Cash receipt missing or changed');
    }

    holderId = receipt.holderId;
  } else if (DEPARTURE_OBLIGATION_KINDS.includes(kind)) {
    const match = remainingObligations.findIndex(
      (item) =>
        item.kind === kind &&
        item.bookingId === bookingId &&
        (item.transactionId ?? undefined) === task.transactionId &&
        item.amountVnd === amountVnd,
    );

    if (match < 0) {
      throw new ConflictException('Obligation changed');
    }

    remainingObligations.splice(match, 1);
  } else if (task.transactionId) {
    throw new BadRequestException('Unexpected transaction');
  }

  return { content, party, holderId };
}

export function needsTaskHandover(
  items: DepartureTask[],
  cash: DepartureCashReceipt[],
  obligations: DepartureObligation[],
) {
  return (
    obligations.some(
      (obligation) =>
        !items.some(
          (task) =>
            task.kind === obligation.kind &&
            task.bookingId === obligation.bookingId &&
            task.transactionId === obligation.transactionId &&
            task.status !== 'completed' &&
            task.amountVnd === obligation.amountVnd,
        ),
    ) ||
    cash.some(
      (receipt) =>
        !items.some(
          (task) =>
            task.kind === 'remittance' &&
            task.transactionId === receipt.transactionId,
        ),
    ) ||
    items.some(
      (task) =>
        task.status !== 'completed' && (!task.operatorId || !task.dueDate),
    )
  );
}

export function requireEditableTask(
  task: DepartureTask | undefined,
  request: UpdateDepartureTaskRequest,
): asserts task is DepartureTask {
  if (
    task &&
    request.restrictToAssignee &&
    task.operatorId !== request.actorUserId
  ) {
    throw new ForbiddenException();
  }

  if (
    !task ||
    task.revision !== request.revision ||
    task.status === 'completed'
  ) {
    throw new ConflictException('Task changed');
  }

  if (
    RESTRICTED_DEPARTURE_TASK_KINDS.includes(task.kind) &&
    !request.canReadPayments
  ) {
    throw new ForbiddenException();
  }
}

function canConfirmTaskCost(
  task: DepartureTask,
  request: UpdateDepartureTaskRequest,
) {
  const { actorUserId } = request;

  if (!request.canConfirmCosts || task.holderId === actorUserId) {
    return false;
  }

  return (
    task.kind !== 'remittance' ||
    (actorUserId !== task.operatorId && actorUserId !== request.operatorId)
  );
}

export function validateTaskSettlement(
  task: DepartureTask,
  request: UpdateDepartureTaskRequest,
) {
  const cost = DEPARTURE_COST_KINDS.includes(task.kind);
  const settlingCost = cost && request.status === 'completed';
  const amountVnd = request.amountVnd ?? task.amountVnd;

  if (
    request.amountVnd !== undefined &&
    (!cost ||
      task.kind === 'remittance' ||
      !Number.isSafeInteger(request.amountVnd) ||
      request.amountVnd < 1)
  ) {
    throw new BadRequestException('Invalid cost amount');
  }

  if (settlingCost) {
    if (!canConfirmTaskCost(task, request)) {
      throw new ForbiddenException();
    }

    if (!request.proof || !amountVnd) {
      throw new BadRequestException('Provide settlement amount and proof');
    }
  }

  return {
    amountVnd,
    requiresReceipt: settlingCost && task.kind === 'remittance',
  };
}

export function prepareTaskUpdate(
  task: DepartureTask,
  request: UpdateDepartureTaskRequest,
) {
  const { status, actorUserId } = request;
  const operatorId = request.operatorId ?? task.operatorId;
  const operatorName = request.operatorName ?? task.operatorName;
  const dueDate = request.dueDate ?? task.dueDate;
  const reason = request.reason?.trim();
  const result = status === 'completed' ? request.result?.trim() : undefined;

  const assignmentChanged =
    operatorId !== task.operatorId || dueDate !== task.dueDate;

  if (
    !actorUserId ||
    (status === 'completed' &&
      DEPARTURE_OBLIGATION_KINDS.includes(task.kind)) ||
    (assignmentChanged && !reason) ||
    (status === 'completed' && !result) ||
    reason?.includes('\0') ||
    result?.includes('\0')
  ) {
    throw new BadRequestException('Invalid task update');
  }

  return { operatorId, operatorName, dueDate, reason, result };
}
