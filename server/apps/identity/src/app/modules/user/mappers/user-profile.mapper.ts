import type {
  InternalUser,
  UserProfile,
} from '@common/interfaces/grpc/identity/v1/identity';
import type { UserWithRoles } from '@common/schemas/user.schema';
import { getAccountFullName } from '@common/utils/account-name.util';

import {
  roleDisplayNamesMapper,
  roleProfileMapper,
} from '@identity/role/mappers/role-profile.mapper';
import type { ManagedAccountRecord } from '@identity/user/repositories/managed-account.repository';
import { isAccessProtected } from '@identity/user/user-access';

export function userProfileMapper(user: UserWithRoles): UserProfile {
  return {
    id: user.id,
    userId: user.userId,
    fullName: getAccountFullName(user),
    email: user.email,
    phoneNumber: user.phoneNumber,
    avatar: user.avatar,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    roles: user.roles.map((role) => roleProfileMapper(role)),
  };
}

export function internalUserProfileMapper(
  user: ManagedAccountRecord,
  actorUserId: string,
): InternalUser {
  return {
    userId: user.userId,
    fullName: user.fullName,
    email: user.email,
    birthDate: user.birthDate,
    phoneNumber: user.phoneNumber,
    avatar: user.avatar,
    address: user.address,
    supportStaffId: user.supportStaffId,
    supportStaff: user.supportStaff,
    role: {
      id: user.role._id.toHexString(),
      name: user.role.name,
      ...roleDisplayNamesMapper(user.role),
    },
    status: user.status,
    ...(user.status !== 'active' && {
      invitationDelivery: user.invitationDelivery,
      invitationResendAt: user.invitationResendAt?.toISOString(),
    }),
    accessProtected: isAccessProtected(user, actorUserId),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
