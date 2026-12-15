import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DepartureEntity } from '@common/schemas/departure.entity';

import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';

@Module({
  imports: [TypeOrmModule.forFeature([DepartureEntity])],
  controllers: [DepartureController],
  providers: [DepartureRepository, DepartureService],
})
export class DepartureModule {}
