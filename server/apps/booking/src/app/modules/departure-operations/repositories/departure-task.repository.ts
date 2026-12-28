import { createHash, randomUUID } from 'node:crypto';
import {
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type {
  UpdateDepartureTaskRequest,
  DepartureTask,
  DepartureTaskInput,
  DepartureTaskSummary,
  AddDepartureTaskRequest,
  DepartureObligation,
  DepartureCashReceipt,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  DEPARTURE_OBLIGATION_KINDS,
  DEPARTURE_COST_KINDS,
  RESTRICTED_DEPARTURE_TASK_KINDS,
} from '@common/constants/departure-operation.constants';
import { departureCode } from '@booking/departure/repositories/departure.expression';

export async function departureObligations(manager: EntityManager, id: string) {
  return manager.query<DepartureObligation[]>(
    `SELECT * FROM departure_obligations WHERE departure_id=$1 ORDER BY code_number,kind,"transactionId"`,
    [id],
  );
}

const cashQuery = `SELECT b.departure_id,r.transaction_id AS "transactionId",r.cash_holder_id AS "holderId",b.id AS "bookingId", 'DT-' || lpad(b.code_number::text,greatest(3,length(b.code_number::text)),'0') AS "bookingCode",c.amount::float8 AS "amountVnd"
FROM booking_receipts r JOIN booking_collections c ON c.id=r.collection_id JOIN bookings b ON b.id=c.booking_id
WHERE b.status='confirmed' AND NOT r.voided AND r.cash_holder_id IS NOT NULL`;

function cashReceipts(manager: EntityManager, id: string) {
  return manager.query<DepartureCashReceipt[]>(
    `${cashQuery} AND b.departure_id=$1 ORDER BY b.code_number,r.transaction_id`,
    [id],
  );
}

async function attachProof(
  manager: EntityManager,
  taskId: string,
  proofId: string,
  proof: string,
) {
  const match =
    /^data:(application\/pdf|image\/(?:jpeg|png));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
      proof,
    );
  const data = Buffer.from(match?.[2] ?? '', 'base64');

  if (
    !match ||
    data.length > 2 * 1024 * 1024 ||
    data.toString('base64') !== match[2] ||
    !(
      (match[1] === 'application/pdf' &&
        data.subarray(0, 5).toString() === '%PDF-' &&
        data.subarray(-1024).includes('%%EOF')) ||
      (match[1] === 'image/jpeg' &&
        data.subarray(0, 3).toString('hex') === 'ffd8ff' &&
        data.subarray(-2).toString('hex') === 'ffd9') ||
      (match[1] === 'image/png' &&
        data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
        data.subarray(-8).toString('hex') === '49454e44ae426082')
    )
  ) {
    throw new BadRequestException('Invalid task proof');
  }

  await manager.query(
    'INSERT INTO departure_task_proofs(id,task_id,proof) VALUES($1,$2,$3)',
    [proofId, taskId, proof],
  );
}

export async function readTaskProof(
  manager: EntityManager,
  id: string,
  proofId: string,
  canReadPayments: boolean,
  operatorId?: string,
) {
  const [record] = await manager.query<{ proof: string }[]>(
    `SELECT p.proof FROM departure_task_proofs p JOIN departure_tasks t ON t.id=p.task_id
     WHERE t.departure_id=$1 AND p.id=$2 AND ($3 OR NOT (t.kind=ANY($4::text[])))
       AND ($5::text IS NULL OR t.operator_id=$5)`,
    [
      id,
      proofId,
      canReadPayments,
      RESTRICTED_DEPARTURE_TASK_KINDS,
      operatorId ?? null,
    ],
  );

  if (!record) {
    throw new NotFoundException('Proof not found');
  }

  return record;
}

export async function handoverTasks(
  manager: EntityManager,
  id: string,
  tasks: DepartureTaskInput[],
  actorUserId: string,
  now: Date,
) {
  const total = tasks.reduce(
    (size, task) =>
      size + Buffer.byteLength(task.proof?.split(',')[1] ?? '', 'base64'),
    0,
  );

  if (total > 2 * 1024 * 1024) {
    throw new BadRequestException('Task attachments exceed 2 MB');
  }

  const obligations = await departureObligations(manager, id);

  const receipts = await cashReceipts(manager, id);

  for (const [index, task] of tasks.entries()) {
    const { kind, operatorId, operatorName, dueDate, bookingId, amountVnd } =
      task;
    const content = task.content?.trim();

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
      const match = obligations.findIndex(
        (item) =>
          item.kind === kind &&
          item.bookingId === bookingId &&
          (item.transactionId ?? undefined) === task.transactionId &&
          item.amountVnd === amountVnd,
      );

      if (match < 0) {
        throw new ConflictException('Obligation changed');
      }

      obligations.splice(match, 1);
    } else if (task.transactionId) {
      throw new BadRequestException('Unexpected transaction');
    }
    if (bookingId) {
      const [booking] = await manager.query(
        "SELECT id FROM bookings WHERE departure_id=$1 AND id=$2 AND status='confirmed'",
        [id, bookingId],
      );

      if (!booking) {
        throw new BadRequestException(
          'Invalid booking for task ' + (index + 1),
        );
      }
    }

    const proofId = task.proof ? randomUUID() : undefined;
    const entry = {
      amountVnd,
      party,
      holderId,
      proofId,
      actorUserId,
      occurredAt: now,
      status: 'pending',
      operatorId,
      operatorName,
      dueDate,
    };
    const [created] = await manager.query<{ id: string }[]>(
      `INSERT INTO departure_tasks(departure_id,kind,content,operator_id,operator_name,due_date,booking_id,amount_vnd,history,transaction_id,party,holder_id)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT DO NOTHING RETURNING id`,
      [
        id,
        kind,
        content,
        operatorId,
        operatorName,
        dueDate,
        bookingId,
        amountVnd,
        JSON.stringify([entry]),
        task.transactionId,
        party,
        holderId,
      ],
    );

    if (!created) {
      throw new ConflictException('Obligation already assigned');
    }

    if (proofId && task.proof) {
      await attachProof(manager, created.id, proofId, task.proof);
    }
  }
}

export async function addDepartureTask(
  manager: EntityManager,
  { id, task, actorUserId }: AddDepartureTaskRequest,
  now: Date,
) {
  if (!task || !actorUserId) {
    throw new BadRequestException('Missing task');
  }

  const [departure] = await manager.query(
    "SELECT id FROM departures WHERE id=$1 AND operation_status='completed' FOR UPDATE",
    [id],
  );

  if (!departure) {
    throw new ConflictException('Departure must be completed');
  }

  await handoverTasks(manager, id, [task], actorUserId, now);
}

export async function listDepartureTaskSummaries(
  manager: EntityManager,
  canReadPayments: boolean,
  now: Date,
) {
  const items = await manager.query<DepartureTaskSummary[]>(
    `WITH cash AS (${cashQuery}), obligations AS (
  SELECT departure_id,kind,"bookingId","bookingCode","transactionId" FROM departure_obligations
  UNION ALL
  SELECT departure_id,'remittance',"bookingId","bookingCode","transactionId" FROM cash
), queue AS (
  SELECT id,departure_id,kind,content,operator_id,operator_name,due_date,status,sequence FROM departure_tasks
  UNION ALL
  SELECT coalesce(o."transactionId",o."bookingId"),o.departure_id,o.kind,o."bookingCode",'','',NULL,'pending',NULL
  FROM obligations o JOIN departures d ON d.id=o.departure_id
  WHERE d.operation_status='completed' AND NOT EXISTS (
    SELECT 1 FROM departure_tasks assigned
    WHERE assigned.departure_id=o.departure_id AND assigned.booking_id=o."bookingId"
    AND assigned.kind=o.kind AND assigned.transaction_id IS NOT DISTINCT FROM o."transactionId"
  )
)
SELECT t.id,t.departure_id AS "departureId",${departureCode} AS "departureCode", t.kind,t.content,t.operator_id AS "operatorId",t.operator_name AS "operatorName",
coalesce(t.due_date::text,'') AS "dueDate", t.status,
t.status <> 'completed' AND t.due_date IS NOT NULL AND t.due_date < today AS overdue,
t.status <> 'completed' AND t.due_date IS NOT NULL AND t.due_date = today AS "dueToday"
FROM queue t JOIN departures departure ON departure.id=t.departure_id
CROSS JOIN (SELECT ($1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today) dates
ORDER BY t.status='completed',t.due_date NULLS FIRST,t.sequence,t.id`,
    [now],
  );

  const progress = new Map<string, { open: number; overdue: number }>();

  for (const task of items) {
    if (task.status === 'completed') {
      continue;
    }

    const counts = progress.get(task.departureId) ?? { open: 0, overdue: 0 };
    counts.open += 1;
    counts.overdue += Number(task.overdue);
    progress.set(task.departureId, counts);
  }

  return {
    items: items.filter(
      (task) =>
        canReadPayments || !RESTRICTED_DEPARTURE_TASK_KINDS.includes(task.kind),
    ),
    progress: Array.from(progress, ([departureId, counts]) => ({
      departureId,
      ...counts,
    })),
  };
}

export async function listDepartureTasks(
  manager: EntityManager,
  id: string,
  now: Date,
) {
  const items = await manager.query<DepartureTask[]>(
    `SELECT id,party,holder_id AS "holderId",transaction_id AS "transactionId",departure_id AS "departureId",kind,content,operator_id AS "operatorId",operator_name AS "operatorName",
due_date::text AS "dueDate",booking_id AS "bookingId",amount_vnd::float8 AS "amountVnd",revision,status,result,history::text AS "historyJson",
status <> 'completed' AND due_date < ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS overdue,
ARRAY(SELECT p.id FROM departure_task_proofs p WHERE p.task_id=t.id) AS "proofIds"
FROM departure_tasks t WHERE departure_id=$1 ORDER BY sequence`,
    [id, now],
  );

  const cash = await cashReceipts(manager, id);
  const obligations = await departureObligations(manager, id);
  const [trip] = await manager.query(
    `SELECT operation_revision, operator_id, ARRAY(SELECT ROW(id,data->>'totalVnd')::text FROM bookings WHERE departure_id=$1 AND status='confirmed' ORDER BY id) AS prices
    FROM departures WHERE id=$1 AND operation_status='departed'`,
    [id],
  );
  const needsHandover =
    obligations.some(
      (o) =>
        !items.some(
          (t) =>
            t.kind === o.kind &&
            t.bookingId === o.bookingId &&
            t.transactionId === o.transactionId &&
            t.status !== 'completed' &&
            t.amountVnd === o.amountVnd,
        ),
    ) ||
    cash.some(
      (r) =>
        !items.some(
          (t) => t.kind === 'remittance' && t.transactionId === r.transactionId,
        ),
    ) ||
    items.some(
      (t) => t.status !== 'completed' && (!t.operatorId || !t.dueDate),
    );

  return {
    items,
    cashReceipts: cash,
    obligations,
    needsHandover,
    completionRevision: trip
      ? createHash('sha256')
          .update(
            JSON.stringify([
              id,
              trip,
              items.map((t) => [t.id, t.revision]),
              cash,
              obligations,
            ]),
          )
          .digest('hex')
      : undefined,
  };
}

export async function updateDepartureTask(
  manager: EntityManager,
  request: UpdateDepartureTaskRequest,
  now: Date,
) {
  const { taskId, id, revision, status, actorUserId } = request;
  await manager.query('SELECT id FROM departures WHERE id=$1 FOR UPDATE', [
    request.id,
  ]);

  const [task] = await manager.query<DepartureTask[]>(
    `SELECT kind,amount_vnd::float8 AS "amountVnd",holder_id AS "holderId",transaction_id AS "transactionId",status,revision,operator_id AS "operatorId",operator_name AS "operatorName",due_date::text AS "dueDate" FROM departure_tasks WHERE id=$1 AND departure_id=$2 FOR UPDATE`,
    [taskId, id],
  );

  if (
    task &&
    request.restrictToAssignee &&
    task.operatorId !== request.actorUserId
  ) {
    throw new ForbiddenException();
  }

  if (!task || task.revision !== revision || task.status === 'completed') {
    throw new ConflictException('Task changed');
  }

  if (
    RESTRICTED_DEPARTURE_TASK_KINDS.includes(task.kind) &&
    !request.canReadPayments
  ) {
    throw new ForbiddenException();
  }

  const cost = DEPARTURE_COST_KINDS.includes(task.kind);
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

  if (cost && status === 'completed') {
    if (
      !request.canConfirmCosts ||
      task.holderId === actorUserId ||
      (task.kind === 'remittance' &&
        (actorUserId === task.operatorId || actorUserId === request.operatorId))
    ) {
      throw new ForbiddenException();
    }

    if (!request.proof || !amountVnd) {
      throw new BadRequestException('Provide settlement amount and proof');
    }

    if (task.kind === 'remittance') {
      const [receipt] = await manager.query(
        'SELECT transaction_id FROM booking_receipts WHERE transaction_id=$1 AND NOT voided AND cash_holder_id=$2 FOR SHARE',
        [task.transactionId, task.holderId],
      );

      if (!receipt) {
        throw new ConflictException('Cash receipt voided');
      }
    }
  }

  const operatorId = request.operatorId ?? task.operatorId;
  const operatorName = request.operatorName ?? task.operatorName;
  const dueDate = request.dueDate ?? task.dueDate;
  const reason = request.reason?.trim();
  const result = status === 'completed' ? request.result?.trim() : undefined;

  if (
    !actorUserId ||
    (status === 'completed' &&
      DEPARTURE_OBLIGATION_KINDS.includes(task.kind)) ||
    ((operatorId !== task.operatorId || dueDate !== task.dueDate) && !reason) ||
    (status === 'completed' && !result) ||
    reason?.includes('\0') ||
    result?.includes('\0')
  ) {
    throw new BadRequestException('Invalid task update');
  }

  const proofId = request.proof ? randomUUID() : undefined;

  if (proofId && request.proof) {
    await attachProof(manager, taskId, proofId, request.proof);
  }

  const entry = {
    amountVnd,
    proofId,
    actorUserId,
    occurredAt: now,
    status,
    operatorId,
    operatorName,
    dueDate,
    reason,
    result,
  };
  await manager.query(
    `UPDATE departure_tasks SET amount_vnd=$8,status=$2,operator_id=$3,operator_name=$4,due_date=$5,result=$6,history=history||$7::jsonb,revision=revision+1 WHERE id=$1`,
    [
      taskId,
      status,
      operatorId,
      operatorName,
      dueDate,
      result,
      JSON.stringify([entry]),
      amountVnd,
    ],
  );
}
