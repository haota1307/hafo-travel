import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import { DASHBOARD_PERMISSIONS } from '@common/constants/enum/role.enum';
import type { Role } from '@common/schemas/role.schema';
import type { User } from '@common/schemas/user.schema';

type UserAccessTarget = Pick<User, 'userId' | 'initialAdministrator'>;

export function isAccessProtected(
  user: UserAccessTarget,
  actorUserId?: string,
) {
  return user.initialAdministrator === true || user.userId === actorUserId;
}

export function requireAccessChange(
  user: UserAccessTarget,
  actorUserId?: string,
) {
  if (actorUserId === '' || isAccessProtected(user, actorUserId)) {
    throw new ForbiddenException('Cannot change this account access');
  }
}

export type AccountAudience = 'internal' | 'customer';

export function requireAssignableRole(role: Role) {
  if (role.disabledAt) {
    throw new ConflictException('The role is disabled');
  }

  if (
    !role.permissions.some((permission) =>
      DASHBOARD_PERMISSIONS.includes(permission),
    )
  ) {
    throw new BadRequestException(
      'The role must grant access to a dashboard page',
    );
  }
}
