import {
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { BookingOverviewDto } from '@common/interfaces/gateway/booking/booking-overview.dto';
import {
  BOOKING_OVERVIEW_SERVICE_NAME,
  type BookingOverviewServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import { requestGrpcRead, type GrpcReadContext } from '@common/utils/rpc.util';

@ApiTags('Bookings')
@Authorization({ secured: true })
@Controller('booking-overview')
export class BookingOverviewController implements OnModuleInit {
  private overview: BookingOverviewServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.overview = this.bookingClient.getService<BookingOverviewServiceClient>(
      BOOKING_OVERVIEW_SERVICE_NAME,
    );
  }

  @Get()
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_GET_ALL])
  @Header('Cache-Control', 'no-store')
  get(
    @Query() query: BookingOverviewDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.overview.getBookingOverview, query, context);
  }

  @Get('occupancy')
  @Permissions([
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_GET_ALL,
    PERMISSION.UI_DASHBOARD_DEPARTURES,
    PERMISSION.DEPARTURE_GET_ALL,
  ])
  @Header('Cache-Control', 'no-store')
  getOccupancy(
    @Query() query: BookingOverviewDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.overview.getBookingOccupancy, query, context);
  }
}
