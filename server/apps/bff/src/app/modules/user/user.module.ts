import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { UserController } from '@bff/user/controllers/user.controller';
import { InternalUserController } from '@bff/user/controllers/internal-user.controller';

@Module({
  imports: [
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE)]),
  ],
  controllers: [UserController, InternalUserController],
})
export class UserModule {}
