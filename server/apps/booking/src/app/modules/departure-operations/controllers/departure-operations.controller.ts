import type {
  AssignCancellationCasesRequest,
  RecordCancellationContactRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import { BadRequestException, Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { ACCOUNT_ID_PATTERN } from '@common/constants/identity-list-sort.constants';
import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  DEPARTURE_OPERATIONS_SERVICE_METHODS,
  DEPARTURE_OPERATIONS_SERVICE_NAME,
  type CancellationCaseQuery,
  type DepartureIdRequest,
  type DepartureManifestRequest,
  type DepartureOperationActorRequest,
  type DepartureOperationListQuery,
  type PublicTourListQuery,
  type UpdateDepartureMeetingRequest,
  type UpdateDepartureAttendanceRequest,
  type UpdateDepartureOperatorRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import { requireBookingId } from '@booking/common/booking.validation';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

@Controller()
export class DepartureOperationsRpcController {
  constructor(
    private readonly operations: DepartureOperationsService,
    private readonly operators: DepartureOperatorRepository,
  ) {}

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.LIST_CANCELLATION_CASES,
  )
  cases(@Payload() query: CancellationCaseQuery) {
    return this.operations.cases(query.departureId);
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.RECORD_CANCELLATION_CONTACT,
  )
  async contact(
    @Payload() input: RecordCancellationContactRequest,
    @ProcessId() processId?: string,
  ) {
    await this.operations.updateCases(input, processId);

    return {};
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.ASSIGN_CANCELLATION_CASES,
  )
  async assignCases(
    @Payload() input: AssignCancellationCasesRequest,
    @ProcessId() processId?: string,
  ) {
    await this.operations.updateCases(input, processId);

    return {};
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.UPDATE_DEPARTURE_OPERATOR,
  )
  async updateOperator(
    @Payload()
    {
      id,
      actorUserId,
      operatorId,
      operatorName,
    }: UpdateDepartureOperatorRequest,
    @ProcessId() processId: string,
  ) {
    if (
      !actorUserId?.trim() ||
      (operatorId === undefined && operatorName !== undefined) ||
      (operatorId !== undefined &&
        (!ACCOUNT_ID_PATTERN.test(operatorId) ||
          !operatorName?.trim() ||
          operatorName.length > 255))
    ) {
      throw new BadRequestException('Invalid departure operator');
    }

    await this.operators.update(
      requireBookingId(id),
      operatorId !== undefined && operatorName !== undefined
        ? { id: operatorId, name: operatorName }
        : null,
      actorUserId,
      processId,
    );

    return {};
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.LIST_DEPARTURE_OPERATIONS,
  )
  list(request: DepartureOperationListQuery) {
    return this.operations.list(request);
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.GET_DEPARTURE_OPERATION_OVERVIEW,
  )
  overview() {
    return this.operations.overview();
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.GET_DEPARTURE_OPERATION,
  )
  get(request: DepartureIdRequest) {
    return this.operations.get(request);
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.GET_DEPARTURE_MANIFEST,
  )
  manifest(request: DepartureManifestRequest) {
    return this.operations.manifest(request);
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.LIST_DEPARTURE_OPERATION_HISTORY,
  )
  history(request: DepartureIdRequest) {
    return this.operations.history(request);
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.UPDATE_DEPARTURE_MEETING,
  )
  updateMeeting(
    @Payload() request: UpdateDepartureMeetingRequest,
    @ProcessId() processId?: string,
  ) {
    return this.operations.updateMeeting(request, processId);
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.UPDATE_DEPARTURE_ATTENDANCE,
  )
  async updateAttendance(
    @Payload() request: UpdateDepartureAttendanceRequest,
    @ProcessId() processId?: string,
  ) {
    await this.operations.updateAttendance(request, processId);

    return {};
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.START_DEPARTURE_GATHERING,
  )
  async startGathering(
    @Payload() request: DepartureOperationActorRequest,
    @ProcessId() processId?: string,
  ) {
    await this.operations.startGathering(request, processId);

    return {};
  }

  @GrpcMethod(
    DEPARTURE_OPERATIONS_SERVICE_NAME,
    DEPARTURE_OPERATIONS_SERVICE_METHODS.LIST_DEPARTURE_OPERATION_TOURS,
  )
  listTours(request: PublicTourListQuery) {
    return this.operations.listTours(request);
  }
}
