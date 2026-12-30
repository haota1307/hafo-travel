import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  Post,
  Put,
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
  WriteDestinationDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  DESTINATION_SERVICE_NAME,
  type DestinationServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

const view = [PERMISSION.UI_DASHBOARD_CATALOGS, PERMISSION.DESTINATION_GET_ALL];

@ApiTags('Destinations')
@Authorization({ secured: true })
@Controller('destinations')
export class DestinationsController implements OnModuleInit {
  private destinations: DestinationServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.destinations = this.bookingClient.getService<DestinationServiceClient>(
      DESTINATION_SERVICE_NAME,
    );
  }

  @Get()
  @Permissions(view)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List managed destinations' })
  list(@ReadGrpcContext() context: GrpcReadContext) {
    return requestGrpcRead(this.destinations.listDestinations, {}, context);
  }

  @Get(':id/usage')
  @Permissions(view)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Count linked tours and list those the staff member can view',
  })
  usage(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const includeDetails = [
      PERMISSION.UI_DASHBOARD_TOURS,
      PERMISSION.TOUR_GET_ALL,
    ].every((permission) => actor.permissions.includes(permission));

    return requestGrpcRead(
      this.destinations.getDestinationUsage,
      { id, locale, includeDetails },
      context,
    );
  }

  @Post()
  @Permissions([...view, PERMISSION.DESTINATION_CREATE])
  @ApiOperation({ summary: 'Create a destination' })
  create(
    @Body() body: WriteDestinationDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.destinations.saveDestination,
      { ...body, id: undefined, actorUserId: actor.userId },
      { processId },
    );
  }

  @Put(':id')
  @Permissions([...view, PERMISSION.DESTINATION_UPDATE])
  @ApiOperation({ summary: 'Update a destination' })
  update(
    @Param() { id }: CatalogIdDto,
    @Body() body: WriteDestinationDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.destinations.saveDestination,
      { ...body, id, actorUserId: actor.userId },
      { processId },
    );
  }

  @Delete(':id')
  @Permissions([...view, PERMISSION.DESTINATION_DELETE])
  @ApiOperation({ summary: 'Delete an unused destination' })
  delete(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.destinations.deleteDestination,
      { id, actorUserId: actor.userId },
      { processId },
    );
  }
}
