import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  type OnModuleInit,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  BulkUpdateDepartureStatusDto,
  CatalogIdDto,
  CatalogLocaleQueryDto,
  DepartureBatchDto,
  DepartureListDto,
  WriteDepartureDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  DEPARTURE_SERVICE_NAME,
  type DepartureServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { IdempotencyKey } from '@bff/common/decorators/idempotency-key.decorator';

function mapDepartureWrite({
  tourId,
  departureDate,
  capacity,
  priceVnd,
  status,
  childPriceVnd,
  infantPriceVnd,
}: WriteDepartureDto) {
  return {
    tourId,
    departureDate,
    capacity,
    priceVnd,
    status,
    childPriceVnd: childPriceVnd ?? undefined,
    infantPriceVnd: infantPriceVnd ?? undefined,
    clearChildPriceVnd: childPriceVnd === null,
    clearInfantPriceVnd: infantPriceVnd === null,
  };
}

@ApiTags('Departures')
@Authorization({ secured: true })
@Controller('departures')
export class DeparturesController implements OnModuleInit {
  private departures: DepartureServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.departures = this.bookingClient.getService<DepartureServiceClient>(
      DEPARTURE_SERVICE_NAME,
    );
  }

  @Get()
  @Permissions([
    PERMISSION.UI_DASHBOARD_DEPARTURES,
    PERMISSION.DEPARTURE_GET_ALL,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List managed departures' })
  list(
    @Query()
    {
      locale,
      page,
      limit,
      search,
      status,
      upcoming,
      sortBy,
      sortOrder,
    }: DepartureListDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.departures.listDepartures,
      {
        locale,
        page,
        limit,
        search,
        status,
        upcoming: upcoming === 'true',
        sortBy,
        sortOrder,
      },
      grpcContext,
    );
  }

  @Get('tours')
  @Permissions([
    PERMISSION.UI_DASHBOARD_DEPARTURES,
    PERMISSION.DEPARTURE_GET_ALL,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List selectable tours for managing departures' })
  tours(
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.departures.listDepartureTours,
      { locale },
      grpcContext,
    );
  }

  @Get(':id')
  @Permissions([
    PERMISSION.UI_DASHBOARD_DEPARTURES,
    PERMISSION.DEPARTURE_GET_ALL,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read a departure' })
  get(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.departures.getDeparture,
      { id, locale },
      grpcContext,
    );
  }

  @Post()
  @Permissions([
    PERMISSION.UI_DASHBOARD_DEPARTURES,
    PERMISSION.DEPARTURE_CREATE,
  ])
  @ApiOperation({ summary: 'Schedule a departure' })
  create(
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body() body: WriteDepartureDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.departures.createDeparture,
      {
        ...mapDepartureWrite(body),
        locale,
        actorUserId: actor.userId,
        idempotencyKey,
      },
      { processId, retryOwned: Boolean(idempotencyKey) },
    );
  }

  @Post('bulk-delete')
  @HttpCode(HttpStatus.OK)
  @Permissions([
    PERMISSION.UI_DASHBOARD_DEPARTURES,
    PERMISSION.DEPARTURE_DELETE,
  ])
  @ApiOperation({ summary: 'Soft delete selected departures' })
  bulkDelete(
    @Body() { ids }: DepartureBatchDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.departures.bulkDeleteDepartures,
      { ids, actorUserId: actor.userId },
      { processId },
    );
  }

  @Patch('bulk-status')
  @Permissions([
    PERMISSION.UI_DASHBOARD_DEPARTURES,
    PERMISSION.DEPARTURE_UPDATE,
  ])
  @ApiOperation({ summary: 'Open or close selected departures' })
  updateStatusMany(
    @Body() { ids, status }: BulkUpdateDepartureStatusDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.departures.bulkUpdateDepartureStatus,
      { ids, status, actorUserId: actor.userId },
      { processId },
    );
  }

  @Patch(':id')
  @Permissions([
    PERMISSION.UI_DASHBOARD_DEPARTURES,
    PERMISSION.DEPARTURE_UPDATE,
  ])
  @ApiOperation({ summary: 'Update a departure and its visibility' })
  update(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body() body: WriteDepartureDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.departures.updateDeparture,
      { ...mapDepartureWrite(body), id, locale, actorUserId: actor.userId },
      { processId },
    );
  }
}
