import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AuthSessionDestination } from '@common/schemas/auth-session.schema';

import { AuthSessionRepository } from '@identity/auth/repositories/auth.repository';

@Module({
  imports: [MongooseModule.forFeature([AuthSessionDestination])],
  providers: [AuthSessionRepository],
  exports: [AuthSessionRepository],
})
export class AuthSessionModule {}
