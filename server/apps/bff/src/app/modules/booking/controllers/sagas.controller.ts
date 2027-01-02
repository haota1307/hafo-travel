import {
  BadRequestException,
  Body,
  ForbiddenException,
  Post,
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { sagaPermissions } from '@common/constants/saga-access';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { CatalogIdDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  SagaInterventionDto,
  SagaListDto,
} from '@common/interfaces/gateway/booking/saga-request.dto';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

function authorized(actor: AuthenticatedActor, step: string, action: string) {
  if (action !== 'retry' && action !== 'verify' && action !== 'confirm') {
    return false;
  }

  return sagaPermissions(step, action)?.every((permission) =>
    actor.permissions.includes(permission),
  );
}

function canRetryAdjustment(actor: AuthenticatedActor, step?: string) {
  if (step === 'collection') {
    return [
      PERMISSION.UI_DASHBOARD_PAYMENTS,
      PERMISSION.PAYMENT_READ,
      PERMISSION.PAYMENT_SYNC,
    ].every((permission) => actor.permissions.includes(permission));
  }

  return !!step && authorized(actor, step, 'retry');
}

@ApiTags('Sagas')
@Authorization({ secured: true })
@Controller('sagas')
export class SagasController implements OnModuleInit {
  private bookings: BookingServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.bookings =
      this.bookingClient.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
  }

  private progress(
    scope: string,
    id: string,
    actor: AuthenticatedActor,
    context: GrpcReadContext,
  ) {
    const includeLink = [
      PERMISSION.UI_DASHBOARD_SAGAS,
      PERMISSION.SAGA_READ,
    ].every((permission) => actor.permissions.includes(permission));

    return requestGrpcRead(
      this.bookings.getOperationProgress,
      { scope, id, includeLink },
      context,
    ).pipe(
      map(({ items }) => ({
        items: items.map((item) =>
          item.adjustmentId && !canRetryAdjustment(actor, item.step)
            ? { ...item, adjustmentId: undefined, step: undefined }
            : item,
        ),
      })),
    );
  }

  @Get('status/sagas/:id')
  @Permissions([PERMISSION.UI_DASHBOARD_SAGAS, PERMISSION.SAGA_READ])
  @Header('Cache-Control', 'no-store')
  sagaProgress(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return this.progress('sagas', id, actor, context);
  }

  @Post('adjustments/:id/:step/retry')
  @Header('Cache-Control', 'no-store')
  retryAdjustment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('step') step: string,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    if (!canRetryAdjustment(actor, step)) {
      throw new ForbiddenException();
    }

    return requestGrpc(
      this.bookings.retryPaymentAdjustment,
      { id, step, actorUserId: actor.userId },
      { processId },
    );
  }

  @Get('status/bookings/:id')
  @Permissions([PERMISSION.UI_DASHBOARD_BOOKINGS, PERMISSION.BOOKING_GET_ALL])
  @Header('Cache-Control', 'no-store')
  bookingsProgress(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return this.progress('bookings', id, actor, context);
  }

  @Get('status/payments/:id')
  @Permissions([PERMISSION.UI_DASHBOARD_PAYMENTS, PERMISSION.PAYMENT_READ])
  @Header('Cache-Control', 'no-store')
  paymentsProgress(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return this.progress('payments', id, actor, context);
  }

  @Get('status/refunds/:id')
  @Permissions([PERMISSION.UI_DASHBOARD_REFUNDS, PERMISSION.REFUND_READ])
  @Header('Cache-Control', 'no-store')
  refundsProgress(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return this.progress('refunds', id, actor, context);
  }

  @Get('status/departures/:id')
  @Permissions([
    PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
    PERMISSION.DEPARTURE_OPERATION_GET_ALL,
    PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
  ])
  @Header('Cache-Control', 'no-store')
  departuresProgress(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return this.progress('departures', id, actor, context);
  }

  @Post(':id/interventions')
  @Permissions([PERMISSION.UI_DASHBOARD_SAGAS, PERMISSION.SAGA_READ])
  @Header('Cache-Control', 'no-store')
  intervene(
    @Param() { id }: CatalogIdDto,
    @Body() { step, direction, revision, reason, action }: SagaInterventionDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    if (!authorized(actor, step, action)) {
      throw new ForbiddenException();
    }

    return requestGrpc(
      this.bookings.interveneSaga,
      {
        id,
        actorUserId: actor.userId,
        step,
        direction,
        revision,
        reason: reason.trim(),
        action,
      },
      { processId },
    );
  }

  @Get(':id')
  @Permissions([PERMISSION.UI_DASHBOARD_SAGAS, PERMISSION.SAGA_READ])
  @Header('Cache-Control', 'no-store')
  get(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const includeBooking = [
      PERMISSION.UI_DASHBOARD_BOOKINGS,
      PERMISSION.BOOKING_GET_ALL,
    ].every((permission) => actor.permissions.includes(permission));

    return requestGrpcRead(
      this.bookings.getSaga,
      { id, includeBooking },
      context,
    ).pipe(
      map(({ target, ...detail }) =>
        target && authorized(actor, target.step, target.action)
          ? {
              ...detail,
              target: {
                ...target,
                outcome:
                  detail.interventions.at(-1)?.actor === actor.userId
                    ? target.outcome
                    : undefined,
              },
            }
          : detail,
      ),
    );
  }

  @Get()
  @Permissions([PERMISSION.UI_DASHBOARD_SAGAS, PERMISSION.SAGA_READ])
  @Header('Cache-Control', 'no-store')
  list(
    @Query()
    {
      from,
      to,
      search,
      page = 1,
      limit = 10,
      names = [],
      statuses = [],
    }: SagaListDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    if (from && to && Date.parse(from) > Date.parse(to)) {
      throw new BadRequestException();
    }

    return requestGrpcRead(
      this.bookings.listSagas,
      { from, to, search: search?.trim(), page, limit, names, statuses },
      context,
    );
  }
}
