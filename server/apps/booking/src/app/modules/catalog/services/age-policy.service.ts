import { BadRequestException, Injectable } from '@nestjs/common';

import type {
  CatalogUsageQuery,
  WriteAgePolicyRequest,
  AgePolicyActionRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { AgePolicyRepository } from '@booking/catalog/repositories/age-policy.repository';
import { staffBookingAudit } from '@booking/common/booking-audit';
import { requireTourLocale } from '@booking/common/booking.validation';
import { BookingClock } from '@booking/common/booking-clock';

@Injectable()
export class AgePolicyService {
  constructor(
    private readonly policies: AgePolicyRepository,
    private readonly clock: BookingClock,
  ) {}

  async list() {
    return { items: await this.policies.list() };
  }

  usage({ id, locale, includeDetails }: CatalogUsageQuery) {
    return this.policies.usage(id, requireTourLocale(locale), includeDetails);
  }

  save(
    {
      name,
      childMinAge,
      adultMinAge,
      actorUserId,
      ...request
    }: WriteAgePolicyRequest,
    context: GrpcCallContext,
  ) {
    const normalized = name.trim().replace(/\s+/gu, ' ');

    if (!normalized || childMinAge < 1 || childMinAge >= adultMinAge) {
      throw new BadRequestException('AGE_POLICY_INVALID');
    }

    return this.policies.save(
      { ...request, name: normalized, childMinAge, adultMinAge },
      staffBookingAudit(actorUserId, this.clock.now(), context.processId),
    );
  }

  setDefault(
    { id, actorUserId }: AgePolicyActionRequest,
    context: GrpcCallContext,
  ) {
    return this.policies.setDefault(
      id,
      staffBookingAudit(actorUserId, this.clock.now(), context.processId),
    );
  }

  delete(
    { id, actorUserId }: AgePolicyActionRequest,
    context: GrpcCallContext,
  ) {
    return this.policies.delete(
      id,
      staffBookingAudit(actorUserId, this.clock.now(), context.processId),
    );
  }
}
