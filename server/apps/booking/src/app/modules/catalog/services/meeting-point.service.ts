import { BadRequestException, Injectable } from '@nestjs/common';

import type {
  CatalogUsageQuery,
  DeleteMeetingPointRequest,
  WriteMeetingPointRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { MeetingPointRepository } from '@booking/catalog/repositories/meeting-point.repository';
import { requireTourLocale } from '@booking/common/booking.validation';
import { BookingClock } from '@booking/common/booking-clock';
import { staffBookingAudit } from '@booking/common/booking-audit';
import { isGoogleMapsUrl } from '@booking/departure-operations/domain/departure-meeting';

@Injectable()
export class MeetingPointService {
  constructor(
    private readonly meetingPoints: MeetingPointRepository,
    private readonly clock: BookingClock,
  ) {}

  async list() {
    return { items: await this.meetingPoints.list() };
  }

  usage({ id, locale, includeDetails }: CatalogUsageQuery) {
    return this.meetingPoints.usage(
      id,
      requireTourLocale(locale),
      includeDetails,
      this.clock.now(),
    );
  }

  save(
    { id, actorUserId, ...point }: WriteMeetingPointRequest,
    context: GrpcCallContext,
  ) {
    if (point.mapsUrl && !isGoogleMapsUrl(point.mapsUrl)) {
      throw new BadRequestException('INVALID_MEETING_POINT_MAPS_URL');
    }

    return this.meetingPoints.save(
      id,
      {
        ...point,
        nameVi: point.nameVi.replace(/\s+/gu, ' '),
        address: point.address.replace(/\s+/gu, ' '),
      },
      staffBookingAudit(actorUserId, this.clock.now(), context.processId),
    );
  }

  delete(
    { id, actorUserId }: DeleteMeetingPointRequest,
    context: GrpcCallContext,
  ) {
    return this.meetingPoints.delete(
      id,
      staffBookingAudit(actorUserId, this.clock.now(), context.processId),
    );
  }
}
