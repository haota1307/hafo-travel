import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { type ClientSession, Types } from 'mongoose';

import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import { PERMISSION, ROLE } from '@common/constants/enum/role.enum';
import { ROLE_LIST_SORT_FIELDS } from '@common/constants/identity-list-sort.constants';
import { ROLE_STATUS_UPDATE_LIMIT } from '@common/constants/role-status.constants';
import type {
  CreateRoleRequest,
  ListRolesRequest,
  PatchRoleRequest,
  SetRolesStatusRequest,
} from '@common/interfaces/grpc/identity/v1/identity';
import type { Role, RoleDisplayNames } from '@common/schemas/role.schema';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';
import { KeyedWriteQueue } from '@common/utils/keyed-write-queue.util';

import {
  auditRoleCreated,
  auditRoleDeleted,
  auditRoleStatusChanged,
  auditRoleUpdated,
} from '@identity/audit-outbox/mappers/audit-changes.mapper';
import {
  type AuditContext,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { normalizeListSort } from '@identity/common/list-sort.util';
import { roleProfileMapper } from '@identity/role/mappers/role-profile.mapper';
import {
  type RoleInput,
  RoleRepository,
} from '@identity/role/repositories/role.repository';
import { sortRoles } from '@identity/role/role-list';
import { applyPermissionChanges } from '@identity/role/role-permissions';

@Injectable()
export class RoleService {
  private readonly roleWrites = new KeyedWriteQueue();

  constructor(
    private readonly roleRepository: RoleRepository,
    private readonly audit: AuditOutboxService,
  ) {}

  async list({ sort }: ListRolesRequest) {
    const order = normalizeListSort(sort, ROLE_LIST_SORT_FIELDS);
    const roles = await this.roleRepository.getAll();
    const memberCounts = await this.getMemberCounts(roles);
    const ordered = order ? sortRoles(roles, memberCounts, order) : roles;

    return ordered.map((role) =>
      roleProfileMapper(role, memberCounts.get(role.id) ?? 0),
    );
  }

  async getById(id: string, session?: ClientSession) {
    this.validateId(id);
    const role = await this.roleRepository.getById(id, session);

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    return role;
  }

  async getMemberCounts(roles: Role[]) {
    if (roles.length === 0) {
      return new Map<string, number>();
    }

    const rows = await this.roleRepository.getMemberCounts(
      roles.map((role) => role._id),
    );

    return new Map(rows.map(({ _id, count }) => [_id.toHexString(), count]));
  }

  async create(data: CreateRoleRequest, processId: string) {
    const input = this.validateInput(data);
    this.requireCustomName(input.name);

    try {
      return await this.audit.transact(
        { actorUserId: data.actorUserId, processId },
        async (session) => {
          const role = await this.roleRepository.create(input, session);

          return { value: role, event: auditRoleCreated(role) };
        },
      );
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async update(id: string, data: CreateRoleRequest, processId: string) {
    this.validateId(id);
    const input = this.validateInput(data);

    return this.withRoleUpdate(id, input.name, () =>
      this.save(id, input, { actorUserId: data.actorUserId, processId }),
    );
  }

  async patch(data: PatchRoleRequest, processId: string) {
    const { id, name, description } = data;
    this.validateId(id);

    if (name !== undefined) {
      this.validateName(name);
    }
    if (description !== undefined) {
      this.validateDescription(description);
    }

    const grant = this.validatePermissions(data.grantPermissions);
    const revoke = this.validatePermissions(data.revokePermissions);
    const info = {
      ...this.validateDisplayNames(data),
      ...(name !== undefined && { name }),
      ...(description !== undefined && { description }),
    };

    if (grant.some((permission) => revoke.includes(permission))) {
      throw new BadRequestException(
        'A permission cannot be granted and revoked in the same request',
      );
    }

    const permissionsOnly =
      Object.keys(info).length === 0 && (grant.length > 0 || revoke.length > 0);

    return this.withRoleUpdate(
      id,
      name,
      async (role) => {
        const current = role.permissions ?? [];
        const permissions =
          grant.length || revoke.length
            ? applyPermissionChanges(current, grant, revoke)
            : current;
        const permissionsChanged =
          permissions.length !== current.length ||
          permissions.some((permission) => !current.includes(permission));
        const changes = { ...info, ...(permissionsChanged && { permissions }) };

        if (Object.keys(changes).length === 0) {
          return role;
        }

        return this.save(
          id,
          changes,
          { actorUserId: data.actorUserId, processId },
          permissionsChanged ? current : undefined,
        );
      },
      permissionsOnly,
    );
  }

  async setStatus(data: SetRolesStatusRequest, processId: string) {
    const { ids, status, actorUserId } = data;

    if (
      !Array.isArray(ids) ||
      ids.length === 0 ||
      ids.length > ROLE_STATUS_UPDATE_LIMIT
    ) {
      throw new BadRequestException('Invalid role ID list');
    }
    if (status !== 'active' && status !== 'disabled') {
      throw new BadRequestException('Invalid role status');
    }

    const roleIds = ids.map((id) => {
      this.validateId(id);

      return id.toLowerCase();
    });

    if (new Set(roleIds).size !== roleIds.length) {
      throw new BadRequestException('Duplicate role IDs');
    }

    const disabled = status === 'disabled';

    return this.withRoleLocks(roleIds, () =>
      this.audit.transactBatch({ actorUserId, processId }, async (session) => {
        const roles = await this.roleRepository.getByIds(roleIds, session);

        if (roles.length !== roleIds.length) {
          throw new NotFoundException('Role not found');
        }
        if (roles.some((role) => this.isSystemRole(role.name))) {
          throw new ForbiddenException(CODE_ERROR.ROLE_SYSTEM_PROTECTED);
        }

        const changed = roles.filter(
          (role) => Boolean(role.disabledAt) !== disabled,
        );

        if (changed.length === 0) {
          return { value: 0, events: [] };
        }

        const result = await this.roleRepository.setDisabledAt(
          changed.map((role) => role._id),
          disabled ? new Date() : null,
          session,
        );

        if (result.matchedCount !== changed.length) {
          throw new ConflictException('Roles changed. Reload and try again.');
        }

        return {
          value: changed.length,
          events: changed.map((role) => auditRoleStatusChanged(role, status)),
        };
      }),
    );
  }

  async delete(id: string, context: AuditContext) {
    this.validateId(id);
    const key = id.toLowerCase();

    await this.roleWrites.run(key, () =>
      this.audit.transact(context, async (session) => {
        const role = await this.requireEditableRole(id, session);

        if (await this.roleRepository.isAssigned(id, session)) {
          throw new ConflictException(
            'Cannot delete a role assigned to a user',
          );
        }

        const result = await this.roleRepository.softDelete(
          id,
          context.actorUserId,
          session,
        );

        if (!result.matchedCount) {
          throw new NotFoundException('Role not found');
        }

        return { value: undefined, event: auditRoleDeleted(role) };
      }),
    );
  }

  async withRoleAssignment<T>(
    ids: string[],
    assign: (roleIds: [Types.ObjectId], role: Role) => Promise<T>,
  ): Promise<T> {
    if (!Array.isArray(ids) || ids.length !== 1) {
      throw new BadRequestException('Exactly one role is required');
    }

    const [id] = ids;
    this.validateId(id);

    return this.roleWrites.run(id.toLowerCase(), async () => {
      const role = await this.roleRepository.getById(id);

      if (!role) {
        throw new BadRequestException('One or more roles do not exist');
      }
      if (role.disabledAt) {
        throw new BadRequestException('Cannot assign a disabled role');
      }

      return assign([role._id], role);
    });
  }

  withRoleLocks<T>(ids: string[], operation: () => Promise<T>) {
    const keys = [...new Set(ids.map((id) => id.toLowerCase()))].sort();
    const run = keys.reduceRight(
      (next, key) => () => this.roleWrites.run(key, next),
      operation,
    );

    return run();
  }

  async withClientRoleAssignment<T>(
    assign: (roleIds: [Types.ObjectId], role: Role) => Promise<T>,
  ): Promise<T> {
    const role = await this.roleRepository.getActiveByName(ROLE.CLIENT);

    if (!role) {
      throw new ServiceUnavailableException('Client role is not configured');
    }

    return assign([role._id], role);
  }

  async lockAssignableRole(role: Role, session: ClientSession) {
    if (this.isSystemRole(role.name)) {
      return role;
    }

    const current = await this.roleRepository.lockAssignment(role._id, session);

    if (!current) {
      throw new ConflictException(
        'The role is no longer available for assignment',
      );
    }

    return current;
  }

  private async withRoleUpdate(
    id: string,
    name: string | undefined,
    write: (role: Role) => Promise<Role | null>,
    permissionsOnly = false,
  ) {
    try {
      const role = await this.roleWrites.run(id.toLowerCase(), async () => {
        const current = await this.requireEditableRole(
          id,
          undefined,
          permissionsOnly,
        );

        if (name !== undefined) {
          this.requireCustomName(name);
        }

        return write(current);
      });

      if (!role) {
        throw new NotFoundException('Role not found');
      }

      return role;
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  private validateId(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid role ID');
    }
  }

  private save(
    id: string,
    changes: Partial<RoleInput>,
    context: AuditContext,
    currentPermissions?: PERMISSION[],
  ) {
    return this.audit.transact(context, async (session) => {
      const permissionsOnly =
        currentPermissions !== undefined &&
        changes.permissions !== undefined &&
        Object.keys(changes).length === 1;
      const before = await this.requireEditableRole(
        id,
        session,
        permissionsOnly,
      );
      const after = await this.roleRepository.update(
        id,
        changes,
        currentPermissions,
        session,
      );

      if (!after && currentPermissions) {
        throw new ConflictException(CODE_ERROR.ROLE_PERMISSIONS_CHANGED);
      }

      return {
        value: after,
        event: after ? auditRoleUpdated(before, after) : undefined,
      };
    });
  }

  private async requireEditableRole(
    id: string,
    session?: ClientSession,
    permissionsOnly = false,
  ) {
    const role = await this.getById(id, session);

    if (
      this.isSystemRole(role.name) &&
      !(permissionsOnly && role.name === ROLE.ADMINISTRATOR)
    ) {
      throw new ForbiddenException(CODE_ERROR.ROLE_SYSTEM_PROTECTED);
    }

    return role;
  }

  private requireCustomName(name: string) {
    if (this.isSystemRole(name)) {
      throw new ConflictException(CODE_ERROR.ROLE_NAME_RESERVED);
    }
  }

  private isSystemRole(name: string) {
    return name === ROLE.ADMINISTRATOR || name === ROLE.CLIENT;
  }

  private validateInput(data: CreateRoleRequest) {
    this.validateName(data.name);
    this.validateDescription(data.description);

    return {
      name: data.name,
      ...this.validateDisplayNames(data),
      description: data.description,
      permissions: this.validatePermissions(data.permissions),
    };
  }

  private validateName(name: string) {
    if (typeof name !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/.test(name)) {
      throw new BadRequestException('Invalid role name');
    }
  }

  private validateDescription(description: string) {
    if (typeof description !== 'string' || description.length > 500) {
      throw new BadRequestException('Invalid role description');
    }
  }

  private validatePermissions(permissions: string[]) {
    if (
      !Array.isArray(permissions) ||
      new Set(permissions).size !== permissions.length ||
      permissions.some(
        (permission) =>
          !Object.values(PERMISSION).includes(permission as PERMISSION),
      )
    ) {
      throw new BadRequestException('Invalid role permissions');
    }

    return permissions as PERMISSION[];
  }

  private validateDisplayNames(data: RoleDisplayNames) {
    const displayNames: RoleDisplayNames = {};

    for (const field of [
      'displayName',
      'displayNameVi',
      'displayNameEn',
    ] as const) {
      const value = data[field];

      if (value === undefined) {
        continue;
      }

      const displayName = typeof value === 'string' ? value.trim() : '';

      if (!displayName || displayName.length > 100) {
        throw new BadRequestException('Invalid role display name');
      }

      displayNames[field] = displayName;
    }

    return displayNames;
  }

  private rethrowWriteError(error: unknown): never {
    if (isMongoDuplicateKeyError(error)) {
      throw new ConflictException('Role name already exists');
    }

    throw error;
  }
}
