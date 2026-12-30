import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import type {
  SagaInterventionDetail,
  SagaInterventionRequest,
  SagaInterventionTarget,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { SagaInstance } from '@common/saga-orchestration';
import type { PaymentSucceededDto } from '@common/interfaces/kafka/payment-events.dto';
import { fingerprintCreateInput } from '@common/utils/create-idempotency.util';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { BookingPaymentUpdatesService } from '@booking/reservation/services/booking-payment-updates.service';
import { BookingReceiptRepository } from '@booking/reservation/repositories/booking-receipt.repository';
import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import {
  interventionTarget,
  publicReason,
} from '@booking/reservation/mappers/saga-detail.mapper';
import { BookingSagaOptions } from '@booking/reservation/sagas/booking-saga.providers';

type VerifiedOutcome =
  | { outcome: 'succeeded'; result: string }
  | { outcome: 'failed' | 'succeeded'; event: PaymentSucceededDto };

@Injectable()
export class SagaInterventionService {
  constructor(
    private readonly options: BookingSagaOptions,
    private readonly database: DataSource,
    private readonly payments: BookingPaymentService,
    private readonly receipts: BookingReceiptRepository,
    private readonly updates: BookingPaymentUpdatesService,
  ) {}

  target(run: SagaInstance): SagaInterventionTarget | undefined {
    return interventionTarget(run, this.options.definitions);
  }

  private async lookup(
    run: SagaInstance,
    processId: string,
  ): Promise<VerifiedOutcome | undefined> {
    if (run.name === 'BookingCheckoutSaga') {
      const { bookingId } = run.input as { bookingId: string };
      const result = await this.payments.verifyCheckout(bookingId, {
        processId,
        retryOwned: true,
      });

      return result ? { outcome: 'succeeded', result } : undefined;
    }
    if (run.name === 'BookingPaymentSettlementSaga') {
      const { event } = run.input as { event: PaymentSucceededDto };
      const state = await this.payments.verifyTransfer(event, processId);

      if (state === 'matched' || state === 'rejected') {
        return {
          outcome: state === 'matched' ? 'failed' : 'succeeded',
          event,
        };
      }
    }

    return;
  }

  async intervene(
    {
      id,
      actorUserId,
      step,
      direction,
      action,
      revision,
      reason,
    }: SagaInterventionRequest,
    processId: string,
  ): Promise<SagaInterventionDetail> {
    const run = await this.options.service.inspect(id);

    if (!run) {
      throw new NotFoundException();
    }

    const target = this.target(run);
    const request = {
      runId: id,
      actor: actorUserId,
      step,
      revision,
      reason: publicReason(reason),
    };

    if (
      run.revision !== revision ||
      !request.reason ||
      target?.step !== step ||
      target.direction !== direction ||
      (target.action !== action && !(action === 'confirm' && target.outcome)) ||
      (action !== 'retry' && action !== 'verify' && action !== 'confirm') ||
      !actorUserId?.trim() ||
      (action === 'confirm' && run.interventions?.at(-1)?.actor !== actorUserId)
    ) {
      throw new ConflictException();
    }

    const verified =
      action === 'retry'
        ? undefined
        : await this.lookup(run, processId).catch(() => undefined);
    const evidence = verified && fingerprintCreateInput(verified);

    if (
      action === 'confirm' &&
      (!verified ||
        target.outcome !== verified.outcome ||
        run.interventions?.at(-1)?.evidence !== evidence)
    ) {
      throw new ConflictException();
    }

    const result = await this.database.transaction(async (manager) => {
      const { service } = this.options;
      let applied: boolean;

      if (action === 'retry') {
        applied =
          direction === 'execute'
            ? await service.retry(request, manager)
            : await service.retryCompensation(request, manager);
      } else if (action === 'verify') {
        run.updatedAt = this.options.now();
        run.interventions ??= [];
        run.interventions.push({
          actor: actorUserId,
          reason: request.reason,
          step,
          revision,
          at: run.updatedAt,
          direction: direction === 'execute' ? 'execute' : 'compensate',
          action,
          outcome: verified?.outcome ?? 'unknown',
          evidence,
        });
        applied = await this.options.repository.save(run, undefined, manager);
      } else if (verified && 'event' in verified) {
        applied = await service.confirm(
          { ...request, direction: 'compensate', outcome: verified.outcome },
          manager,
        );

        if (applied && verified.outcome === 'succeeded') {
          await this.receipts.review(verified.event, manager);
        }
      } else if (verified) {
        applied = await service.confirm(
          {
            ...request,
            direction: 'execute',
            outcome: 'succeeded',
            result: verified.result,
          },
          manager,
        );
      } else {
        throw new ConflictException();
      }

      if (!applied) {
        throw new ConflictException();
      }

      const saved = await this.options.repository.find(id, manager);
      const event = saved?.interventions?.at(-1);

      if (!event) {
        throw new ConflictException();
      }

      const at = new Date(event.at);

      await recordBookingAudit(
        manager,
        staffBookingAudit(actorUserId, at, processId),
        `saga.${action}`,
        { id },
        [
          { name: 'step', after: step },
          { name: 'direction', after: direction },
          { name: 'reason', after: event.reason },
          { name: 'outcome', after: event.outcome },
        ],
      );

      return {
        actor: actorUserId,
        step,
        direction,
        action: event.action,
        outcome: event.outcome,
        reason: event.reason,
        at: at.toISOString(),
      };
    });

    if (
      action === 'confirm' &&
      verified &&
      'event' in verified &&
      verified.outcome === 'succeeded'
    ) {
      await this.updates.publish(verified.event.referenceId);
    }

    return result;
  }
}
