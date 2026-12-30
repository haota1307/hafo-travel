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
  WriteAgePolicyDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  AGE_POLICY_SERVICE_NAME,
  type AgePolicyServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

const view = [PERMISSION.UI_DASHBOARD_CATALOGS, PERMISSION.AGE_POLICY_GET_ALL];

@ApiTags('AgePolicies')
@Authorization({ secured: true })
@Controller('age-policies')
export class AgePoliciesController implements OnModuleInit {
  private agePolicies: AgePolicyServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.agePolicies = this.bookingClient.getService<AgePolicyServiceClient>(
      AGE_POLICY_SERVICE_NAME,
    );
  }

  @Get()
  @Permissions(view)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List managed age policies' })
  list(@ReadGrpcContext() context: GrpcReadContext) {
    return requestGrpcRead(this.agePolicies.listAgePolicies, {}, context);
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
      this.agePolicies.getAgePolicyUsage,
      { id, locale, includeDetails },
      context,
    );
  }

  @Post()
  @Permissions([...view, PERMISSION.AGE_POLICY_CREATE])
  @ApiOperation({ summary: 'Create an age policy' })
  create(
    @Body() body: WriteAgePolicyDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.agePolicies.saveAgePolicy,
      { ...body, id: undefined, actorUserId: actor.userId },
      { processId },
    );
  }

  @Put(':id')
  @Permissions([...view, PERMISSION.AGE_POLICY_UPDATE])
  @ApiOperation({ summary: 'Update an age policy' })
  update(
    @Param() { id }: CatalogIdDto,
    @Body() body: WriteAgePolicyDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.agePolicies.saveAgePolicy,
      { ...body, id, actorUserId: actor.userId },
      { processId },
    );
  }

  @Put(':id/default')
  @Permissions([...view, PERMISSION.AGE_POLICY_UPDATE])
  @ApiOperation({ summary: 'Set the default age policy for new tours' })
  setDefault(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.agePolicies.setDefaultAgePolicy,
      { id, actorUserId: actor.userId },
      { processId },
    );
  }

  @Delete(':id')
  @Permissions([...view, PERMISSION.AGE_POLICY_DELETE])
  @ApiOperation({ summary: 'Delete an unused age policy' })
  delete(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.agePolicies.deleteAgePolicy,
      { id, actorUserId: actor.userId },
      { processId },
    );
  }
}
