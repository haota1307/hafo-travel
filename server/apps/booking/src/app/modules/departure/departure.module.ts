import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureEntity } from '@booking/departure/entities/departure.entity';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';

@Module({
  imports: [TypeOrmModule.forFeature([DepartureEntity])],
  controllers: [DepartureController],
  providers: [DepartureRepository, DepartureService],
})
export class DepartureModule {}
