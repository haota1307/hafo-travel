import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Types } from 'mongoose';

import {
  ACCOUNT_FULL_NAME_MAX_LENGTH,
  isAccountFullNameValid,
} from '@common/constants/account-name.constants';
import {
  ACCOUNT_STATUSES,
  CUSTOMER_LIST_SORT_FIELDS,
} from '@common/constants/identity-list-sort.constants';
import { normalizeListSort } from '@common/utils/list-sort.util';
import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import type {
  CreateUserRequest,
  ListCustomersRequest,
} from '@common/interfaces/grpc/identity/v1/identity';

import {
  auditUserCreated,
  auditUserRoleChanged,
} from '@identity/audit-outbox/mappers/audit-changes.mapper';
import {
  type AuditContext,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { RoleService } from '@identity/role/services/role.service';
import { createUserRequestMapper } from '@identity/user/mappers/user-request.mapper';
import { UserRepository } from '@identity/user/repositories/user.repository';
import { requireAccessChange } from '@identity/user/user-access';

@Injectable()
export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly roleService: RoleService,
    private readonly audit: AuditOutboxService,
  ) {}

  async create(data: CreateUserRequest, processId: string) {
    const fullName = data.fullName?.trim() ?? '';

    if (!isAccountFullNameValid(fullName)) {
      throw new BadRequestException('Invalid account name');
    }

    const existingUser = await this.userRepository.exists(data.email);

    if (existingUser) {
      throw new BadRequestException(CODE_ERROR.USER_ALREADY_EXISTS);
    }

    return this.roleService.withRoleAssignment(data.roles, (roles, role) => {
      const userId = randomUUID();
      const input = createUserRequestMapper(
        { ...data, fullName },
        userId,
        roles,
      );

      return this.audit.transact(
        { actorUserId: data.actorUserId, processId },
        async (session) => {
          const currentRole = await this.roleService.lockAssignableRole(
            role,
            session,
          );
          const user = await this.userRepository.create(input, session);

          return {
            value: user,
            event: auditUserCreated({ userId, fullName }, currentRole),
          };
        },
      );
    });
  }

  listCustomers({
    page,
    limit,
    search = '',
    statuses = [],
    sort,
  }: ListCustomersRequest) {
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50 ||
      [...search].length > ACCOUNT_FULL_NAME_MAX_LENGTH ||
      statuses.some(
        (status) => !ACCOUNT_STATUSES.some((value) => value === status),
      )
    ) {
      throw new BadRequestException('Invalid customer list query');
    }

    const order = normalizeListSort(sort, CUSTOMER_LIST_SORT_FIELDS);

    return this.userRepository.listCustomers(
      page,
      limit,
      search.trim(),
      statuses,
      order,
    );
  }

  getUserByUserId(userId: string, includePhoneNumber = false) {
    return this.userRepository.getByUserId(userId, includePhoneNumber);
  }

  getAuthProfileByEmail(email: string) {
    return this.userRepository.getAuthProfileByEmail(email);
  }

  getAuthProfileById(profileId: Types.ObjectId) {
    return this.userRepository.getAuthProfileById(profileId);
  }

  setRoles(userId: string, roles: string[], context: AuditContext) {
    return this.roleService.withRoleAssignment(roles, (roleIds, role) =>
      this.audit.transact(context, async (session) => {
        const target = await this.userRepository.getAccessTarget(
          userId,
          session,
        );

        if (!target) {
          throw new NotFoundException(CODE_ERROR.USER_NOT_FOUND);
        }

        requireAccessChange(target, context.actorUserId);

        const currentRole = await this.roleService.lockAssignableRole(
          role,
          session,
        );
        const user = await this.userRepository.setRoles(
          userId,
          roleIds,
          session,
        );

        if (!user) {
          throw new NotFoundException(CODE_ERROR.USER_NOT_FOUND);
        }

        const before = target.roles?.length === 1 ? target.roles[0] : undefined;

        return {
          value: user,
          event: auditUserRoleChanged(
            { ...target, userId },
            before,
            currentRole,
          ),
        };
      }),
    );
  }
}
