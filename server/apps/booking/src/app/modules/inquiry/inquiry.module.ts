import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { InquiryController } from '@booking/inquiry/controllers/inquiry.controller';
import { InquiryEntity } from '@booking/inquiry/entities/inquiry.entity';
import { InquiryRepository } from '@booking/inquiry/repositories/inquiry.repository';
import { InquiryService } from '@booking/inquiry/services/inquiry.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([InquiryEntity]),
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE)]),
  ],
  controllers: [InquiryController],
  providers: [InquiryRepository, InquiryService],
})
export class InquiryModule {}
