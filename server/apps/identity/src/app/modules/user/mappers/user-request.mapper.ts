import type { Types } from 'mongoose';

import type { CreateUserRequest } from '@common/interfaces/grpc/identity/v1/identity';
import type { User } from '@common/schemas/user.schema';

export const createUserRequestMapper = (
  data: CreateUserRequest,
  userId: string,
  roles: [Types.ObjectId],
): Partial<User> => {
  return {
    fullName: data.fullName,
    email: data.email,
    userId,
    roles,
  };
};
