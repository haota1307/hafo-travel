import { Injectable } from '@nestjs/common';

import { SagaOrchestrationWorker } from '@common/saga-orchestration';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';

@Injectable()
export class BookingPaymentSyncService {
  constructor(private readonly worker: SagaOrchestrationWorker) {}

  async booking(
    result: Promise<
      Booking & { checkoutRunId?: string; departureChangeRunId?: string }
    >,
  ) {
    const { checkoutRunId, departureChangeRunId, ...booking } = await result;
    const runId = checkoutRunId ?? departureChangeRunId;

    if (runId) {
      await this.worker.runIfDue(runId);
    }

    return booking;
  }
}
