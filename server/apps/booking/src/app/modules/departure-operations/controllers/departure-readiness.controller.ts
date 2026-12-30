import { setNotificationProcessId } from '@common/notification-delivery/postgres';
import { BadRequestException, Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';
import { DataSource } from 'typeorm';

import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  DEPARTURE_READINESS_SERVICE_METHODS,
  DEPARTURE_READINESS_SERVICE_NAME,
  type CancelDepartureRequest,
  type DepartureTaskProofRequest,
  type DepartureTaskScope,
  type AddDepartureTaskRequest,
  type UpdateDepartureTaskRequest,
  type CompleteDepartureRequest,
  type ConfirmDepartureRequest,
  type DepartureReadinessRequest,
  type DepartureReadiness,
  type ReopenDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import { BookingClock } from '@booking/common/booking-clock';
import { requireBookingId } from '@booking/common/booking.validation';
import {
  readTaskProof,
  addDepartureTask,
  listDepartureTaskSummaries,
  updateDepartureTask,
  listDepartureTasks,
} from '@booking/departure-operations/repositories/departure-task.repository';
import { completeDeparture } from '@booking/departure-operations/repositories/departure-completion.repository';
import { confirmDeparture } from '@booking/departure-operations/repositories/departure-confirmation.repository';
import { readDepartureReadiness } from '@booking/departure-operations/repositories/departure-readiness.repository';
import {
  cancelDeparture,
  previewCancellation,
} from '@booking/departure-operations/repositories/departure-cancellation.repository';
import { reopenDeparture } from '@booking/departure-operations/repositories/departure-reopen.repository';

import { BookingSagaOptions } from '@booking/reservation/sagas/booking-saga.providers';

@Controller()
export class DepartureReadinessRpcController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
    private readonly sagas: BookingSagaOptions,
  ) {}

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.ADD_DEPARTURE_TASK,
  )
  async addTask(
    @Payload() request: AddDepartureTaskRequest,
    @ProcessId() processId?: string,
  ) {
    requireBookingId(request.id);

    await this.dataSource.transaction(async (manager) => {
      await setNotificationProcessId(manager, processId);
      await addDepartureTask(manager, request, this.clock.now());
    });

    return {};
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.LIST_DEPARTURE_TASK_SUMMARIES,
  )
  summaries(@Payload() scope: DepartureTaskScope) {
    return listDepartureTaskSummaries(
      this.dataSource.manager,
      scope.canReadPayments,
      this.clock.now(),
    );
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.GET_DEPARTURE_TASK_PROOF,
  )
  proof({
    id,
    proofId,
    canReadPayments,
    operatorId,
  }: DepartureTaskProofRequest) {
    return readTaskProof(
      this.dataSource.manager,
      requireBookingId(id),
      requireBookingId(proofId),
      canReadPayments,
      operatorId,
    );
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.UPDATE_DEPARTURE_TASK,
  )
  async updateTask(
    @Payload() request: UpdateDepartureTaskRequest,
    @ProcessId() processId?: string,
  ) {
    await this.dataSource.transaction(async (manager) => {
      await setNotificationProcessId(manager, processId);
      await updateDepartureTask(manager, request, this.clock.now());
    });

    return {};
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.LIST_DEPARTURE_TASKS,
  )
  tasks({ id }: DepartureReadinessRequest) {
    return listDepartureTasks(
      this.dataSource.manager,
      requireBookingId(id),
      this.clock.now(),
    );
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.GET_DEPARTURE_READINESS,
  )
  get({ id }: DepartureReadinessRequest): Promise<DepartureReadiness> {
    const departureId = requireBookingId(id);

    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const {
        departureId: resultId,
        ready,
        blockers,
        manifestRevision,
        unmarkedPassengers,
      } = await readDepartureReadiness(manager, departureId, this.clock.now());

      return {
        departureId: resultId,
        ready,
        blockers,
        manifestRevision,
        unmarkedPassengers,
      };
    });
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.CONFIRM_DEPARTURE,
  )
  async confirm(
    @Payload() request: ConfirmDepartureRequest,
    @ProcessId() processId?: string,
  ) {
    const { id, actorUserId, manifestRevision, confirmedAbsentCount } = request;

    if (!actorUserId?.trim() || actorUserId.length > 128) {
      throw new BadRequestException('Invalid staff actor');
    }
    if (
      !/^[a-f0-9]{64}$/.test(manifestRevision) ||
      confirmedAbsentCount === undefined ||
      !Number.isInteger(confirmedAbsentCount) ||
      confirmedAbsentCount < 0 ||
      confirmedAbsentCount > 2147483647
    ) {
      throw new BadRequestException('Invalid departure confirmation');
    }

    const departureId = requireBookingId(id);
    await this.dataSource.transaction((manager) =>
      confirmDeparture(
        manager,
        { ...request, id: departureId, confirmedAbsentCount },
        this.clock,
        processId,
      ),
    );

    return {};
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.PREVIEW_CANCELLATION,
  )
  preview({ id }: DepartureReadinessRequest) {
    return this.dataSource.transaction('REPEATABLE READ', (manager) =>
      previewCancellation(manager, requireBookingId(id), this.clock.now()),
    );
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.CANCEL_DEPARTURE,
  )
  async cancel(
    @Payload() request: CancelDepartureRequest,
    @ProcessId() processId?: string,
  ) {
    await this.dataSource.transaction((manager) =>
      cancelDeparture(
        manager,
        this.sagas,
        { ...request, id: requireBookingId(request.id) },
        this.clock,
        processId,
      ),
    );

    return {};
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.COMPLETE_DEPARTURE,
  )
  async complete(
    @Payload() request: CompleteDepartureRequest,
    @ProcessId() processId?: string,
  ) {
    await this.dataSource.transaction((manager) =>
      completeDeparture(
        manager,
        { ...request, id: requireBookingId(request.id) },
        this.clock,
        processId,
      ),
    );

    return {};
  }

  @GrpcMethod(
    DEPARTURE_READINESS_SERVICE_NAME,
    DEPARTURE_READINESS_SERVICE_METHODS.REOPEN_DEPARTURE,
  )
  async reopen(
    @Payload() { id, actorUserId, reason, completion }: ReopenDepartureRequest,
    @ProcessId() processId?: string,
  ) {
    const departureId = requireBookingId(id);
    const explanation = reason?.trim();

    if (
      !actorUserId?.trim() ||
      actorUserId.length > 128 ||
      !explanation ||
      explanation.length > 1000 ||
      explanation.includes('\0')
    ) {
      throw new BadRequestException('Invalid departure reopening');
    }

    await this.dataSource.transaction((manager) =>
      reopenDeparture(
        manager,
        departureId,
        actorUserId,
        explanation,
        completion ?? false,
        this.clock,
        processId,
      ),
    );

    return {};
  }
}
