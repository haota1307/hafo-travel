import { Injectable, Optional } from '@nestjs/common';

import { SagaOrchestrationWorker } from '@common/saga-orchestration';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';

import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';

@Injectable()
export class BookingPaymentSyncService {
  constructor(
    private readonly worker: SagaOrchestrationWorker,
    @Optional() private readonly payments?: BookingPaymentService,
  ) {}

  async booking(
    result: Promise<
      Booking & { checkoutRunId?: string; departureChangeRunId?: string }
    >,
    context: GrpcCallContext,
  ) {
    const { checkoutRunId, departureChangeRunId, ...booking } = await result;
    const runId = checkoutRunId ?? departureChangeRunId;

    if (runId) {
      await this.worker.runIfDue(runId);
    } else {
      await this.payments?.syncRevisions(context, booking.id);
    }

    return booking;
  }

  async revisions<T>(
    result: Promise<T>,
    context: GrpcCallContext,
    id?: string,
  ) {
    const response = await result;

    await this.payments?.syncRevisions(context, id);

    return response;
  }
}
