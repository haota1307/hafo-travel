import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { HTTP_MESSAGE } from '@common/constants/enum/http-message.enum';
import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  IDENTITY_SERVICE_METHODS,
  IDENTITY_SERVICE_NAME,
  type CreateUserRequest,
  type CreateUserResponse,
  type GetUserByIdRequest,
  type GetUserByIdResponse,
  type ListReviewAuthorsRequest,
  type ListReviewAuthorsResponse,
  type SetUserRolesRequest,
} from '@common/interfaces/grpc/identity/v1/identity';

import { userProfileMapper } from '@identity/user/mappers/user-profile.mapper';
import { UserService } from '@identity/user/services/user.service';

@Controller()
export class UserController {
  constructor(private readonly userService: UserService) {}

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.CREATE_USER)
  async createUser(
    @Payload() params: CreateUserRequest,
    @ProcessId() processId: string,
  ): Promise<CreateUserResponse> {
    await this.userService.create(params, processId);

    return { message: HTTP_MESSAGE.CREATED };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.LIST_REVIEW_AUTHORS,
  )
  async listReviewAuthors({
    userIds,
  }: ListReviewAuthorsRequest): Promise<ListReviewAuthorsResponse> {
    return { items: await this.userService.reviewAuthors(userIds) };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.GET_USER_BY_ID)
  async getUserById(params: GetUserByIdRequest): Promise<GetUserByIdResponse> {
    const user = await this.userService.getUserByUserId(
      params.userId,
      params.includePhoneNumber,
    );

    if (!user) {
      return {};
    }

    return {
      user: userProfileMapper(user),
      ...(user.lockedAt && { locked: true }),
    };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.SET_USER_ROLES)
  async setUserRoles(
    @Payload() params: SetUserRolesRequest,
    @ProcessId() processId: string,
  ): Promise<GetUserByIdResponse> {
    const user = await this.userService.setRoles(params.userId, params.roles, {
      actorUserId: params.actorUserId,
      processId,
    });

    return { user: userProfileMapper(user) };
  }
}
