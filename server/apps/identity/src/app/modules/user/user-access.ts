import { ForbiddenException } from '@nestjs/common';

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
