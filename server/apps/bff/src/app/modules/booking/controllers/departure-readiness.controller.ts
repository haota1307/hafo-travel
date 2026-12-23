import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  type OnModuleInit,
  Param,
  Post,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { CatalogIdDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  ConfirmDepartureDto,
  ReopenDepartureDto,
} from '@common/interfaces/gateway/booking/departure-operation.dto';
import {
  DEPARTURE_READINESS_SERVICE_NAME,
  type DepartureReadinessServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpcData,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

const detailPermissions = [
  PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
  PERMISSION.DEPARTURE_OPERATION_GET_ALL,
  PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
];

const confirmPermissions = [
  ...detailPermissions,
  PERMISSION.DEPARTURE_OPERATION_CONFIRM,
];

@ApiTags('Departure operations')
@Authorization({ secured: true })
@Controller('departure-operations')
export class DepartureReadinessController implements OnModuleInit {
  private readiness: DepartureReadinessServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.readiness =
      this.bookingClient.getService<DepartureReadinessServiceClient>(
        DEPARTURE_READINESS_SERVICE_NAME,
      );
  }

  @Get(':id/readiness')
  @Permissions(confirmPermissions)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Check whether a departure can be confirmed' })
  get(
    @Param() { id }: CatalogIdDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.readiness.getDepartureReadiness,
      { id },
      context,
    );
  }

  @Post(':id/confirm')
  @Permissions(confirmPermissions)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirm a departure and close sales' })
  async confirm(
    @Param() { id }: CatalogIdDto,
    @Body() body: ConfirmDepartureDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    await requestGrpcData(
      this.readiness.confirmDeparture,
      {
        id,
        manifestRevision: body.manifestRevision,
        confirmedAbsentCount: body.confirmedAbsentCount,
        actorUserId: actor.userId,
      },
      context,
    );
  }

  @Post(':id/reopen')
  @Permissions([...detailPermissions, PERMISSION.DEPARTURE_OPERATION_REOPEN])
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Reopen a departed trip for attendance' })
  async reopen(
    @Param() { id }: CatalogIdDto,
    @Body() { reason }: ReopenDepartureDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    await requestGrpcData(
      this.readiness.reopenDeparture,
      { id, reason, actorUserId: actor.userId },
      context,
    );
  }
}
