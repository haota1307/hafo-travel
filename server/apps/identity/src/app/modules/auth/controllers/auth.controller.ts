import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  IDENTITY_SERVICE_METHODS,
  IDENTITY_SERVICE_NAME,
  type LoginRequest,
  type LogoutRequest,
  type LogoutResponse,
  type RefreshSessionRequest,
} from '@common/interfaces/grpc/identity/v1/identity';
import { grpcCallContext } from '@common/utils/rpc.util';

import { AuthService } from '@identity/auth/services/auth.service';

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.LOGIN)
  login(
    request: LoginRequest,
    metadata: Metadata,
    call: ServerUnaryCall<LoginRequest, unknown>,
  ) {
    return this.authService.login(
      request,
      grpcCallContext(metadata, call).processId,
    );
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.REFRESH_SESSION)
  refreshSession({ refreshToken }: RefreshSessionRequest) {
    return this.authService.refreshSession(refreshToken);
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.LOGOUT)
  async logout(
    { refreshToken }: LogoutRequest,
    metadata: Metadata,
    call: ServerUnaryCall<LogoutRequest, unknown>,
  ): Promise<LogoutResponse> {
    await this.authService.logout(
      refreshToken,
      grpcCallContext(metadata, call).processId,
    );

    return {};
  }
}
