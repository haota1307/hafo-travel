import {
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import {
  CatalogLocaleQueryDto,
  PublicTourIdPathDto,
  PublicTourPathDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  CATALOG_SERVICE_NAME,
  type CatalogServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import { requestGrpcRead, type GrpcReadContext } from '@common/utils/rpc.util';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import {
  mapPublicTourDetail,
  mapPublicTourList,
} from '@bff/booking/mappers/tour.mapper';

@ApiTags('Public tours')
@Authorization({ secured: false })
@Controller('public/tours')
export class PublicToursController implements OnModuleInit {
  private catalog: CatalogServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.catalog =
      this.bookingClient.getService<CatalogServiceClient>(CATALOG_SERVICE_NAME);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'List published tour cards in the requested language',
  })
  list(
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.catalog.listPublicTours,
      { locale },
      grpcContext,
    ).pipe(map(mapPublicTourList));
  }

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Read a published tour and its open upcoming departures',
  })
  get(
    @Param() { slug }: PublicTourPathDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.catalog.getPublicTour,
      { slug, locale },
      grpcContext,
    ).pipe(map(mapPublicTourDetail));
  }

  @Get('by-id/:publicId')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read a published tour by public ID' })
  getByPublicId(
    @Param() { publicId }: PublicTourIdPathDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.catalog.getPublicTour,
      { slug: '', publicId, locale },
      grpcContext,
    ).pipe(map(mapPublicTourDetail));
  }
}
