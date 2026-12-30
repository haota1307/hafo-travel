import { Injectable } from '@nestjs/common';

import type {
  CatalogUsageQuery,
  WriteDestinationRequest,
  DeleteDestinationRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { DestinationRepository } from '@booking/catalog/repositories/destination.repository';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import { staffBookingAudit } from '@booking/common/booking-audit';
import { requireTourLocale } from '@booking/common/booking.validation';
import { BookingClock } from '@booking/common/booking-clock';

@Injectable()
export class DestinationService {
  constructor(
    private readonly destinations: DestinationRepository,
    private readonly media: TourMediaService,
    private readonly clock: BookingClock,
  ) {}

  async list() {
    return { items: await this.destinations.list() };
  }

  usage({ id, locale, includeDetails }: CatalogUsageQuery) {
    return this.destinations.usage(
      id,
      requireTourLocale(locale),
      includeDetails,
    );
  }

  async save(
    {
      id,
      nameVi,
      nameEn,
      description,
      active,
      mediaId,
      actorUserId,
    }: WriteDestinationRequest,
    context: GrpcCallContext,
  ) {
    const image = mediaId
      ? await this.media.getMedia(mediaId.toLowerCase(), context)
      : undefined;

    return this.destinations.save(
      id,
      { nameVi, nameEn, description, active, image },
      staffBookingAudit(actorUserId, this.clock.now(), context.processId),
    );
  }

  delete(
    { id, actorUserId }: DeleteDestinationRequest,
    context: GrpcCallContext,
  ) {
    return this.destinations.delete(
      id,
      staffBookingAudit(actorUserId, this.clock.now(), context.processId),
    );
  }
}
