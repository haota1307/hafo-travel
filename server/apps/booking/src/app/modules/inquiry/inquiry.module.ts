import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { InquiryEntity } from '@common/entities/inquiry.entity';

import { BookingClock } from '@booking/common/booking-clock';
import { InquiryFollowUpService } from '@booking/inquiry/services/inquiry-follow-up.service';
import { InquiryController } from '@booking/inquiry/controllers/inquiry.controller';
import { InquiryRepository } from '@booking/inquiry/repositories/inquiry.repository';
import { InquiryService } from '@booking/inquiry/services/inquiry.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([InquiryEntity]),
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE)]),
  ],
  controllers: [InquiryController],
  providers: [
    BookingClock,
    InquiryRepository,
    InquiryService,
    InquiryFollowUpService,
  ],
})
export class InquiryModule {}
