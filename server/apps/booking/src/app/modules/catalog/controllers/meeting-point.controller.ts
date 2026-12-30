import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  MEETING_POINT_SERVICE_METHODS,
  MEETING_POINT_SERVICE_NAME,
  type CatalogUsageQuery,
  type MeetingPoint,
  type MeetingPointId,
  type DeleteMeetingPointRequest,
  type WriteMeetingPointRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import { grpcCallContext } from '@common/utils/rpc.util';
import { MeetingPointService } from '@booking/catalog/services/meeting-point.service';

@Controller()
export class MeetingPointController {
  constructor(private readonly meetingPoints: MeetingPointService) {}

  @GrpcMethod(
    MEETING_POINT_SERVICE_NAME,
    MEETING_POINT_SERVICE_METHODS.LIST_MEETING_POINTS,
  )
  listMeetingPoints() {
    return this.meetingPoints.list();
  }

  @GrpcMethod(
    MEETING_POINT_SERVICE_NAME,
    MEETING_POINT_SERVICE_METHODS.GET_MEETING_POINT_USAGE,
  )
  getMeetingPointUsage(request: CatalogUsageQuery) {
    return this.meetingPoints.usage(request);
  }

  @GrpcMethod(
    MEETING_POINT_SERVICE_NAME,
    MEETING_POINT_SERVICE_METHODS.SAVE_MEETING_POINT,
  )
  saveMeetingPoint(
    request: WriteMeetingPointRequest,
    metadata: Metadata,
    call: ServerUnaryCall<WriteMeetingPointRequest, MeetingPoint>,
  ) {
    return this.meetingPoints.save(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    MEETING_POINT_SERVICE_NAME,
    MEETING_POINT_SERVICE_METHODS.DELETE_MEETING_POINT,
  )
  deleteMeetingPoint(
    request: DeleteMeetingPointRequest,
    metadata: Metadata,
    call: ServerUnaryCall<DeleteMeetingPointRequest, MeetingPointId>,
  ) {
    return this.meetingPoints.delete(request, grpcCallContext(metadata, call));
  }
}
