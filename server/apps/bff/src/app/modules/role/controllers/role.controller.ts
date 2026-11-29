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
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  PatchRoleRequestDto,
  SaveRoleRequestDto,
} from '@common/interfaces/gateway/role/role-request.dto';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import { requestGrpc } from '@common/utils/rpc.util';

@ApiTags('Role')
@Authorization({ secured: true })
@Controller('role')
export class RoleController implements OnModuleInit {
  private users: IdentityServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.users = this.identityClient.getService<IdentityServiceClient>(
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
  list(@ProcessId() processId: string) {
    return requestGrpc(this.users.listRoles, {}, { processId }).pipe(
      map((response) => response.roles),
    );
  }

  @Get(':id')
  @Permissions([PERMISSION.ROLE_GET_BY_ID])
  @ApiOperation({ summary: 'Get a role by MongoDB ID' })
  get(@Param('id') id: string, @ProcessId() processId: string) {
    return requestGrpc(
      this.users.getRole,
      { id, includeMemberCount: true },
      { processId },
    ).pipe(map((response) => response.role));
  }

  @Post()
  @Permissions([PERMISSION.ROLE_CREATE])
  @ApiOperation({ summary: 'Create a role' })
  create(@Body() body: SaveRoleRequestDto, @ProcessId() processId: string) {
    return requestGrpc(this.users.createRole, body, { processId }).pipe(
      map((response) => response.role),
    );
  }

  @Put(':id')
  @Permissions([PERMISSION.ROLE_UPDATE])
  @ApiOperation({
    summary: 'Update the role code, display name and permissions',
  })
  update(
    @Param('id') id: string,
    @Body() body: SaveRoleRequestDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.users.updateRole,
      {
        id,
        name: body.name,
        displayName: body.displayName,
        displayNameVi: body.displayNameVi,
        displayNameEn: body.displayNameEn,
        description: body.description,
        permissions: body.permissions,
      },
      { processId },
    ).pipe(map((response) => response.role));
  }

  @Patch(':id')
  @Permissions([PERMISSION.ROLE_UPDATE])
  @ApiOperation({ summary: 'Update selected role fields and grants' })
  patch(
    @Param('id') id: string,
    @Body() body: PatchRoleRequestDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.users.patchRole,
      {
        ...body,
        id,
        grantPermissions: body.grantPermissions ?? [],
        revokePermissions: body.revokePermissions ?? [],
      },
      { processId },
    ).pipe(map((response) => response.role));
  }

  @Delete(':id')
  @Permissions([PERMISSION.ROLE_DELETE])
  @ApiOperation({ summary: 'Delete a role and revoke its permissions' })
  delete(@Param('id') id: string, @ProcessId() processId: string) {
    return requestGrpc(this.users.deleteRole, { id }, { processId }).pipe(
      map((response) => response.message),
    );
  }
}
