import {
  BadRequestException,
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
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  BulkDeleteToursDto,
  CatalogIdDto,
  CatalogLocaleQueryDto,
  CreateTourDto,
  TourListDto,
  TourLocalePathDto,
  UpdateTourGuestAgeRulesDto,
  WriteTourPageDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  AGE_POLICY_SERVICE_NAME,
  type AgePolicyServiceClient,
  CATALOG_SERVICE_NAME,
  type CatalogServiceClient,
  DESTINATION_SERVICE_NAME,
  type DestinationServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { mapTourDetail } from '@bff/booking/mappers/tour.mapper';
import { IdempotencyKey } from '@bff/common/decorators/idempotency-key.decorator';

@ApiTags('Tours')
@Authorization({ secured: true })
@Controller('tours')
export class ToursController implements OnModuleInit {
  private agePolicies: AgePolicyServiceClient;
  private catalog: CatalogServiceClient;
  private destinations: DestinationServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.agePolicies = this.bookingClient.getService<AgePolicyServiceClient>(
      AGE_POLICY_SERVICE_NAME,
    );
    this.catalog =
      this.bookingClient.getService<CatalogServiceClient>(CATALOG_SERVICE_NAME);
    this.destinations = this.bookingClient.getService<DestinationServiceClient>(
      DESTINATION_SERVICE_NAME,
    );
  }

  @Patch(':id/guest-age-rules')
  @Permissions([
    PERMISSION.UI_DASHBOARD_TOURS,
    PERMISSION.TOUR_UPDATE,
    PERMISSION.TOUR_PUBLISH,
  ])
  @ApiOperation({ summary: 'Update the guest age rules for both languages' })
  updateGuestAgeRules(
    @Param() { id }: CatalogIdDto,
    @Body() { guestAgeRules, agePolicyId }: UpdateTourGuestAgeRulesDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    if (
      guestAgeRules &&
      guestAgeRules.childMinAge >= guestAgeRules.adultMinAge
    ) {
      throw new BadRequestException('Invalid tour guest age rules');
    }

    return requestGrpc(
      this.catalog.updateTourGuestAgeRules,
      {
        id,
        guestAgeRules: guestAgeRules ?? undefined,
        useDefaultAgePolicy: guestAgeRules === null,
        agePolicyId: agePolicyId ?? undefined,
        unlinkAgePolicy: agePolicyId === null,
        actorUserId: actor.userId,
      },
      { processId },
    ).pipe(
      map(({ guestAgeRules, agePolicySource }) => ({
        guestAgeRules,
        agePolicySource: agePolicySource ?? undefined,
      })),
    );
  }

  @Get()
  @Permissions([PERMISSION.UI_DASHBOARD_TOURS, PERMISSION.TOUR_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List managed tours and their publication states' })
  list(
    @Query()
    { locale, page, limit, search, status, sortBy, sortOrder }: TourListDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.catalog.listTours,
      { locale, page, limit, search, status, sortBy, sortOrder },
      grpcContext,
    );
  }

  @Get('age-policies')
  @Permissions([PERMISSION.UI_DASHBOARD_TOURS, PERMISSION.TOUR_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List active age policies for tour editors' })
  agePolicyOptions(@ReadGrpcContext() context: GrpcReadContext) {
    return requestGrpcRead(this.agePolicies.listAgePolicies, {}, context).pipe(
      map(({ items }) => ({
        items: items
          .filter((item) => item.active)
          .map(({ id, name, childMinAge, adultMinAge, active, isDefault }) => ({
            id,
            name,
            childMinAge,
            adultMinAge,
            active,
            isDefault,
          })),
      })),
    );
  }

  @Get('destinations')
  @Permissions([PERMISSION.UI_DASHBOARD_TOURS, PERMISSION.TOUR_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List destination choices for tour editors' })
  destinationOptions(@ReadGrpcContext() context: GrpcReadContext) {
    return requestGrpcRead(
      this.destinations.listDestinations,
      {},
      context,
    ).pipe(
      map(({ items }) => ({
        items: items.map(({ id, nameVi, nameEn, active }) => ({
          id,
          nameVi,
          nameEn,
          active,
        })),
      })),
    );
  }

  @Get(':id')
  @Permissions([PERMISSION.UI_DASHBOARD_TOURS, PERMISSION.TOUR_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read the draft and publication states for a tour' })
  get(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.catalog.getTour,
      { id, locale },
      grpcContext,
    ).pipe(map(mapTourDetail));
  }

  @Post()
  @Permissions([PERMISSION.UI_DASHBOARD_TOURS, PERMISSION.TOUR_CREATE])
  @ApiOperation({ summary: 'Create a tour with a Vietnamese draft' })
  create(
    @Body()
    {
      title,
      locationLabel,
      durationDays,
      durationNights,
      destinationIds,
      agePolicyId,
      guestAgeRules,
    }: CreateTourDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.catalog.createTour,
      {
        title,
        locationLabel,
        destinationIds,
        durationDays,
        durationNights,
        agePolicyId: agePolicyId ?? undefined,
        guestAgeRules: guestAgeRules ?? undefined,
        actorUserId: actor.userId,
        idempotencyKey,
      },
      { processId, retryOwned: Boolean(idempotencyKey) },
    ).pipe(map(mapTourDetail));
  }

  @Post('bulk-delete')
  @HttpCode(HttpStatus.OK)
  @Permissions([PERMISSION.UI_DASHBOARD_TOURS, PERMISSION.TOUR_DELETE])
  @ApiOperation({ summary: 'Soft delete selected tours' })
  bulkDelete(
    @Body() { ids }: BulkDeleteToursDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.catalog.bulkDeleteTours,
      { ids, actorUserId: actor.userId },
      { processId },
    );
  }

  @Patch(':id/drafts/:locale')
  @Permissions([PERMISSION.UI_DASHBOARD_TOURS, PERMISSION.TOUR_UPDATE])
  @ApiOperation({ summary: 'Save a versioned tour draft' })
  saveDraft(
    @Param() { id, locale }: TourLocalePathDto,
    @Body() { version, page }: WriteTourPageDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.catalog.saveTourDraft,
      { id, locale, version, page, actorUserId: actor.userId },
      { processId },
    ).pipe(map(mapTourDetail));
  }

  @Post(':id/publish/:locale')
  @HttpCode(HttpStatus.OK)
  @Permissions([
    PERMISSION.UI_DASHBOARD_TOURS,
    PERMISSION.TOUR_UPDATE,
    PERMISSION.TOUR_PUBLISH,
  ])
  @ApiOperation({ summary: 'Save and publish one language of a tour' })
  publish(
    @Param() { id, locale }: TourLocalePathDto,
    @Body() { version, page }: WriteTourPageDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.catalog.publishTour,
      { id, locale, version, page, actorUserId: actor.userId },
      { processId },
    ).pipe(map(mapTourDetail));
  }
}
