import {
  Body,
  Controller,
  Delete,
  Param,
  Put,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Post,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  CatalogIdDto,
  CatalogLocaleQueryDto,
  WriteMeetingPointDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  MEETING_POINT_SERVICE_NAME,
  type MeetingPointServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

const view = [
  PERMISSION.UI_DASHBOARD_CATALOGS,
  PERMISSION.MEETING_POINT_GET_ALL,
];

@ApiTags('Meeting Points')
@Authorization({ secured: true })
@Controller('meeting-points')
export class MeetingPointsController implements OnModuleInit {
  private meetingPoints: MeetingPointServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.meetingPoints =
      this.bookingClient.getService<MeetingPointServiceClient>(
        MEETING_POINT_SERVICE_NAME,
      );
  }

  @Get()
  @Permissions(view)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List managed meeting points' })
  list(@ReadGrpcContext() context: GrpcReadContext) {
    return requestGrpcRead(this.meetingPoints.listMeetingPoints, {}, context);
  }

  @Get('options')
  @Permissions([
    PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
    PERMISSION.DEPARTURE_OPERATION_GET_ALL,
    PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
    PERMISSION.DEPARTURE_OPERATION_UPDATE,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Choose an active meeting point for a departure' })
  async options(@ReadGrpcContext() context: GrpcReadContext) {
    const { items } = await requestGrpcReadData(
      this.meetingPoints.listMeetingPoints,
      {},
      context,
    );

    return {
      items: items
        .filter((point) => point.active)
        .map(
          ({
            id,
            nameVi,
            nameEn,
            address,
            mapsUrl,
            directionsVi,
            directionsEn,
          }) => ({
            id,
            nameVi,
            nameEn,
            address,
            mapsUrl,
            directionsVi,
            directionsEn,
          }),
        ),
    };
  }

  @Get(':id/usage')
  @Permissions(view)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Count linked departures and list those the staff member can view',
  })
  usage(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const includeDetails = [
      PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
      PERMISSION.DEPARTURE_OPERATION_GET_ALL,
      PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
    ].every((permission) => actor.permissions.includes(permission));

    return requestGrpcRead(
      this.meetingPoints.getMeetingPointUsage,
      { id, locale, includeDetails },
      context,
    );
  }

  @Post()
  @Permissions([...view, PERMISSION.MEETING_POINT_CREATE])
  @ApiOperation({ summary: 'Create a meeting point' })
  create(
    @Body() body: WriteMeetingPointDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.meetingPoints.saveMeetingPoint,
      { ...body, id: undefined, actorUserId: actor.userId },
      { processId },
    );
  }

  @Put(':id')
  @Permissions([...view, PERMISSION.MEETING_POINT_UPDATE])
  @ApiOperation({ summary: 'Update a meeting point' })
  update(
    @Param() { id }: CatalogIdDto,
    @Body() body: WriteMeetingPointDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.meetingPoints.saveMeetingPoint,
      { ...body, id, actorUserId: actor.userId },
      { processId },
    );
  }

  @Delete(':id')
  @Permissions([...view, PERMISSION.MEETING_POINT_DELETE])
  @ApiOperation({ summary: 'Delete an unused meeting point' })
  delete(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.meetingPoints.deleteMeetingPoint,
      { id, actorUserId: actor.userId },
      { processId },
    );
  }
}
