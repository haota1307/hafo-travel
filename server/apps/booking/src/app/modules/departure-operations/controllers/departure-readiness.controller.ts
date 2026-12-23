import { BadRequestException, Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';
import { DataSource } from 'typeorm';

import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  DEPARTURE_READINESS_SERVICE_METHODS,
  DEPARTURE_READINESS_SERVICE_NAME,
  type ConfirmDepartureRequest,
  type DepartureReadinessRequest,
  type DepartureReadiness,
  type ReopenDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import { BookingClock } from '@booking/common/booking-clock';
import { requireBookingId } from '@booking/common/booking.validation';
import { confirmDeparture } from '@booking/departure-operations/repositories/departure-confirmation.repository';
import { readDepartureReadiness } from '@booking/departure-operations/repositories/departure-readiness.repository';
import { reopenDeparture } from '@booking/departure-operations/repositories/departure-reopen.repository';

@Controller()
export class DepartureReadinessRpcController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
  ) {}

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
    DEPARTURE_READINESS_SERVICE_METHODS.REOPEN_DEPARTURE,
  )
  async reopen(
    @Payload() { id, actorUserId, reason }: ReopenDepartureRequest,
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
        this.clock,
        processId,
      ),
    );

    return {};
  }
}
