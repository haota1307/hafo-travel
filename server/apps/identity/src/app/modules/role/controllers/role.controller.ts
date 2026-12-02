import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { HTTP_MESSAGE } from '@common/constants/enum/http-message.enum';
import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  IDENTITY_SERVICE_METHODS,
  IDENTITY_SERVICE_NAME,
  type CreateRoleRequest,
  type ListRolesRequest,
  type PatchRoleRequest,
  type RoleIdRequest,
  type SetRolesStatusRequest,
  type UpdateRoleRequest,
} from '@common/interfaces/grpc/identity/v1/identity';

import { roleProfileMapper } from '@identity/role/mappers/role-profile.mapper';
import { RoleService } from '@identity/role/services/role.service';

@Controller()
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.LIST_ROLES)
  async list(request: ListRolesRequest) {
    return { roles: await this.roleService.list(request) };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.GET_ROLE)
  async get(params: RoleIdRequest) {
    const role = await this.roleService.getById(params.id);

    if (!params.includeMemberCount) {
      return { role: roleProfileMapper(role) };
    }

    const memberCounts = await this.roleService.getMemberCounts([role]);

    return { role: roleProfileMapper(role, memberCounts.get(role.id) ?? 0) };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.CREATE_ROLE)
  async create(
    @Payload() params: CreateRoleRequest,
    @ProcessId() processId: string,
  ) {
    const role = await this.roleService.create(params, processId);

    return { role: roleProfileMapper(role) };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.UPDATE_ROLE)
  async update(
    @Payload() params: UpdateRoleRequest,
    @ProcessId() processId: string,
  ) {
    const role = await this.roleService.update(params.id, params, processId);

    return { role: roleProfileMapper(role) };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.PATCH_ROLE)
  async patch(
    @Payload() params: PatchRoleRequest,
    @ProcessId() processId: string,
  ) {
    const role = await this.roleService.patch(params, processId);

    return { role: roleProfileMapper(role) };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.DELETE_ROLE)
  async delete(
    @Payload() params: RoleIdRequest,
    @ProcessId() processId: string,
  ) {
    await this.roleService.delete(params.id, {
      actorUserId: params.actorUserId,
      processId,
    });

    return { message: HTTP_MESSAGE.DELETED };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.SET_ROLES_STATUS)
  async setStatus(
    @Payload() params: SetRolesStatusRequest,
    @ProcessId() processId: string,
  ) {
    const updatedCount = await this.roleService.setStatus(params, processId);

    return { updatedCount };
  }
}
