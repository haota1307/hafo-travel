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
  Put,
  Query,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { canReadPayments } from '@bff/booking/controllers/booking-payment-access';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import {
  CatalogIdDto,
  CatalogLocaleQueryDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  AssignCancellationCasesDto,
  CancellationContactDto,
  CancellationCaseQueryDto,
  DepartureOperationListDto,
  UpdateDepartureOperatorDto,
  UpdateDepartureMeetingDto,
  UpdateDepartureAttendanceDto,
} from '@common/interfaces/gateway/booking/departure-operation.dto';
import {
  DepartureManifestBookingDto,
  UpdateDeparturePassengerDto,
} from '@common/interfaces/gateway/booking/departure-passenger.dto';
import {
  BOOKING_SERVICE_NAME,
  DEPARTURE_OPERATIONS_SERVICE_NAME,
  type BookingServiceClient,
  type DepartureOperationsServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  requestGrpcData,
  requestGrpcRead,
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { departureManifestWorkbook } from '@bff/booking/departure-manifest-workbook';

const listPermissions = [
  PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
  PERMISSION.DEPARTURE_OPERATION_GET_ALL,
];

const detailPermissions = [
  ...listPermissions,
  PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
];

const updatePermissions = [
  ...detailPermissions,
  PERMISSION.DEPARTURE_OPERATION_UPDATE,
];

@ApiTags('Departure operations')
@Authorization({ secured: true })
@Controller('departure-operations')
export class DepartureOperationsController implements OnModuleInit {
  private identity: IdentityServiceClient;
  private operations: DepartureOperationsServiceClient;
  private bookings: BookingServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
    this.operations =
      this.bookingClient.getService<DepartureOperationsServiceClient>(
        DEPARTURE_OPERATIONS_SERVICE_NAME,
      );
    this.bookings =
      this.bookingClient.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
  }

  @Get()
  @Permissions(listPermissions)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List departures for operations' })
  list(
    @Query()
    {
      locale,
      page,
      limit,
      search,
      tourId,
      dateFrom,
      dateTo,
      sortOrder,
      operationStatus,
      includePast,
      mine,
      missingPassengers,
      missingMeeting,
      excludeDeparted,
      hasConfirmedBookings,
    }: DepartureOperationListDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.operations.listDepartureOperations,
      {
        locale,
        page,
        limit,
        search,
        tourId,
        dateFrom,
        dateTo,
        sortOrder,
        operationStatus,
        includePast: includePast === 'true',
        operatorId: mine === 'true' ? actor.userId : undefined,
        missingPassengers: missingPassengers === 'true',
        missingMeeting: missingMeeting === 'true',
        excludeDeparted: excludeDeparted === 'true',
        hasConfirmedBookings: hasConfirmedBookings === 'true',
      },
      context,
    );
  }

  @Get('overview')
  @Permissions([PERMISSION.UI_DASHBOARD, ...listPermissions])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Read departure operation alerts for the next seven days',
  })
  overview(@ReadGrpcContext() context: GrpcReadContext) {
    return requestGrpcRead(
      this.operations.getDepartureOperationOverview,
      {},
      context,
    );
  }

  @Get('tours')
  @Permissions(listPermissions)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List tour filters for departure operations' })
  listTours(
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.operations.listDepartureOperationTours,
      { locale },
      context,
    );
  }

  @Get('cases/list')
  @Permissions(detailPermissions)
  @Header('Cache-Control', 'no-store')
  async cases(
    @Query() query: CancellationCaseQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const { items, ...progress } = await requestGrpcReadData(
      this.operations.listCancellationCases,
      query,
      context,
    );
    const canViewContact = [
      PERMISSION.UI_DASHBOARD_BOOKINGS,
      PERMISSION.BOOKING_GET_ALL,
    ].every((permission) => actor.permissions.includes(permission));
    const canViewPayments = canReadPayments(actor);

    return {
      ...progress,
      items: items.map((item) => ({
        ...item,
        retainedVnd: canViewPayments ? item.retainedVnd : undefined,
        contactPhone: canViewContact ? item.contactPhone : undefined,
        contactEmail: canViewContact ? item.contactEmail : undefined,
        cancellationEmailFailed: canViewContact
          ? item.cancellationEmailFailed
          : undefined,
      })),
    };
  }

  private async operatorName(
    operatorId: string | null,
    context: GrpcReadContext,
  ) {
    let operatorName: string | undefined;

    if (operatorId !== null) {
      const { items } = await requestGrpcReadData(
        this.identity.listDepartureOperators,
        { userId: operatorId },
        context,
      );
      const operator = items.find((item) => item.userId === operatorId);

      if (!operator) {
        throw new BadRequestException(
          'Selected departure operator is unavailable',
        );
      }

      operatorName = operator.name;
    }

    return operatorName;
  }

  @Post('cases/assign')
  @Permissions(updatePermissions)
  @HttpCode(HttpStatus.NO_CONTENT)
  async assignCases(
    @Body() { cases, operatorId }: AssignCancellationCasesDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const operatorName = await this.operatorName(operatorId, context);

    await requestGrpcData(
      this.operations.assignCancellationCases,
      {
        cases,
        actorUserId: actor.userId,
        operatorId: operatorId ?? undefined,
        operatorName,
      },
      context,
    );
  }

  @Post('cases/contact')
  @Permissions(updatePermissions)
  @HttpCode(HttpStatus.NO_CONTENT)
  async contact(
    @Body() body: CancellationContactDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    await requestGrpcData(
      this.operations.recordCancellationContact,
      { ...body, actorUserId: actor.userId },
      context,
    );
  }

  @Get('operators')
  @Permissions(updatePermissions)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List eligible departure operators' })
  listOperators(@ReadGrpcContext() context: GrpcReadContext) {
    return requestGrpcRead(this.identity.listDepartureOperators, {}, context);
  }

  @Put(':id/operator')
  @Permissions(updatePermissions)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Assign or clear the departure operator' })
  async updateOperator(
    @Param() { id }: CatalogIdDto,
    @Body() { operatorId }: UpdateDepartureOperatorDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const operatorName = await this.operatorName(operatorId, context);

    await requestGrpcData(
      this.operations.updateDepartureOperator,
      {
        id,
        actorUserId: actor.userId,
        operatorId: operatorId ?? undefined,
        operatorName,
      },
      context,
    );
  }

  @Get(':id')
  @Permissions(detailPermissions)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read a departure operation' })
  get(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.operations.getDepartureOperation,
      { id, locale },
      context,
    );
  }

  @Get(':id/manifest')
  @Permissions(detailPermissions)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read the passenger manifest for a departure' })
  async getManifest(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const { groups } = await requestGrpcReadData(
      this.operations.getDepartureManifest,
      { id, locale, includeOperation: false },
      context,
    );

    return { groups };
  }

  @Get(':id/manifest/export')
  @Permissions([...detailPermissions, PERMISSION.DEPARTURE_OPERATION_EXPORT])
  @ApiOperation({ summary: 'Download the current passenger manifest as Excel' })
  async exportManifest(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
    @Res() response: Response,
  ) {
    const { operation, groups } = await requestGrpcReadData(
      this.operations.getDepartureManifest,
      { id, locale, includeOperation: true },
      context,
    );

    if (!operation) {
      throw new ServiceUnavailableException('Departure details unavailable');
    }

    const file = departureManifestWorkbook(locale, operation, groups);
    response.attachment(file.filename).set({
      'Cache-Control': 'private, no-store',
      'Content-Type': file.contentType,
      'Content-Length': String(file.bytes.length),
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(file.bytes);
  }

  @Put(':id/meeting')
  @Permissions(updatePermissions)
  @ApiOperation({ summary: 'Update a departure meeting' })
  updateMeeting(
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @Body()
    {
      meetingPointId,
      reapplyMeetingPoint,
      ...meeting
    }: UpdateDepartureMeetingDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcData(
      this.operations.updateDepartureMeeting,
      {
        id,
        locale,
        meeting,
        meetingPointId,
        reapplyMeetingPoint,
        actorUserId: actor.userId,
      },
      context,
    );
  }

  @Put(':id/attendance')
  @Permissions([
    ...detailPermissions,
    PERMISSION.DEPARTURE_OPERATION_ATTENDANCE,
  ])
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Update attendance for a departure passenger or booking',
  })
  async updateAttendance(
    @Param() { id }: CatalogIdDto,
    @Body() body: UpdateDepartureAttendanceDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    await requestGrpcData(
      this.operations.updateDepartureAttendance,
      {
        ...body,
        id,
        actorUserId: actor.userId,
      },
      context,
    );
  }

  @Post(':id/start-gathering')
  @Permissions([
    ...detailPermissions,
    PERMISSION.DEPARTURE_OPERATION_ATTENDANCE,
  ])
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Start gathering for a departure' })
  async startGathering(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    await requestGrpcData(
      this.operations.startDepartureGathering,
      { id, actorUserId: actor.userId },
      context,
    );
  }

  @Get(':id/history')
  @Permissions(detailPermissions)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read a departure operation history' })
  async listHistory(
    @UserData() actor: AuthenticatedActor,
    @Param() { id }: CatalogIdDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const history = await requestGrpcData(
      this.operations.listDepartureOperationHistory,
      { id, locale },
      context,
    );

    if (!canReadPayments(actor)) {
      for (const entry of history.items) {
        if (
          entry.action === 'departure_cancelled' ||
          entry.action === 'departure_completed'
        ) {
          const details = JSON.parse(entry.detailsJson);
          delete details.retainedVnd;
          delete details.hasShortage;
          delete details.shortageExplanation;
          delete details.shortageResolution;
          delete details.shortageApproved;
          entry.detailsJson = JSON.stringify(details);
        }
      }
    }

    return history;
  }

  @Patch(':id/manifest/:bookingId/passengers')
  @Permissions([...detailPermissions, PERMISSION.BOOKING_UPDATE])
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Update one passenger on the departure manifest' })
  async updatePassenger(
    @Param() { id, bookingId }: DepartureManifestBookingDto,
    @Body() body: UpdateDeparturePassengerDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const { confirmPresentRemoval, ...mutation } = body;

    await requestGrpcData(
      this.bookings.updateBookingPassengers,
      {
        id: bookingId,
        locale,
        actorUserId: actor.userId,
        passengers: [],
        departureMutation: { ...mutation, departureId: id },
        removalConfirmation:
          confirmPresentRemoval && mutation.passengerId
            ? { passengerIds: [mutation.passengerId] }
            : undefined,
      },
      context,
    );
  }
}
