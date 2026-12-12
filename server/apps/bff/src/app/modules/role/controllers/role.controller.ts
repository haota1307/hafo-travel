import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  type OnModuleInit,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  ListRolesQueryDto,
  PatchRoleRequestDto,
  SaveRoleRequestDto,
  SetRolesStatusRequestDto,
} from '@common/interfaces/gateway/role/role-request.dto';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

@ApiTags('Role')
@Authorization({ secured: true })
@Controller('role')
export class RoleController implements OnModuleInit {
  private identity: IdentityServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
  }

  @Get('permissions')
  @Permissions([PERMISSION.ROLE_GET_ALL])
  @ApiOperation({ summary: 'List available application permissions' })
  permissions() {
    return Object.values(PERMISSION);
  }

  @Get()
  @Permissions([PERMISSION.ROLE_GET_ALL])
  @ApiOperation({ summary: 'List roles' })
  list(
    @Query() { sortBy, sortOrder, locale }: ListRolesQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.identity.listRoles,
      { sort: sortBy ? { sortBy, sortOrder, locale } : undefined },
      grpcContext,
    ).pipe(map((response) => response.roles));
  }

  @Get(':id')
  @Permissions([PERMISSION.ROLE_GET_BY_ID])
  @ApiOperation({ summary: 'Get a role by MongoDB ID' })
  get(
    @Param('id') id: string,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.identity.getRole,
      { id, includeMemberCount: true },
      grpcContext,
    ).pipe(map((response) => response.role));
  }

  @Post()
  @Permissions([PERMISSION.ROLE_CREATE])
  @ApiOperation({ summary: 'Create a role' })
  create(
    @Body() body: SaveRoleRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.identity.createRole,
      { ...body, actorUserId: actor.userId },
      { processId },
    ).pipe(map((response) => response.role));
  }

  @Put(':id')
  @Permissions([PERMISSION.ROLE_UPDATE])
  @ApiOperation({
    summary: 'Update the role code, display name and permissions',
  })
  update(
    @Param('id') id: string,
    @Body() body: SaveRoleRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.identity.updateRole,
      {
        id,
        name: body.name,
        displayName: body.displayName,
        displayNameVi: body.displayNameVi,
        displayNameEn: body.displayNameEn,
        description: body.description,
        permissions: body.permissions,
        actorUserId: actor.userId,
      },
      { processId },
    ).pipe(map((response) => response.role));
  }

  @Patch('status')
  @Permissions([PERMISSION.ROLE_UPDATE])
  @ApiOperation({ summary: 'Set the status of selected roles' })
  setStatus(
    @Body() body: SetRolesStatusRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.identity.setRolesStatus,
      { ...body, actorUserId: actor.userId },
      { processId },
    );
  }

  @Patch(':id')
  @Permissions([PERMISSION.ROLE_UPDATE])
  @ApiOperation({ summary: 'Update selected role fields and grants' })
  patch(
    @Param('id') id: string,
    @Body() body: PatchRoleRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.identity.patchRole,
      {
        ...body,
        id,
        grantPermissions: body.grantPermissions ?? [],
        revokePermissions: body.revokePermissions ?? [],
        actorUserId: actor.userId,
      },
      { processId },
    ).pipe(map((response) => response.role));
  }

  @Delete(':id')
  @Permissions([PERMISSION.ROLE_DELETE])
  @ApiOperation({ summary: 'Soft delete an unassigned role' })
  delete(
    @Param('id') id: string,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.identity.deleteRole,
      { id, actorUserId: actor.userId },
      { processId },
    ).pipe(map((response) => response.message));
  }
}
