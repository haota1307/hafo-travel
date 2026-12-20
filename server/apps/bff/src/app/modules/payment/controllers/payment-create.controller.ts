import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { BookingOverviewDto } from '@common/interfaces/gateway/booking/booking-overview.dto';
import {
  CollectCashDto,
  CreatePaymentDto,
  PaymentBookingQueryDto,
  ReissuePaymentDto,
} from '@common/interfaces/gateway/payment/payment-request.dto';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { IdempotencyKey } from '@bff/common/decorators/idempotency-key.decorator';

@ApiTags('Payments')
@Authorization({ secured: true })
@Controller('payments')
export class PaymentCreateController implements OnModuleInit {
  private bookings: BookingServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.bookings =
      this.client.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
  }

  private requireCollectionPermission(actor: AuthenticatedActor) {
    if (
      !actor.permissions.includes(PERMISSION.PAYMENT_CREATE) &&
      !actor.permissions.includes(PERMISSION.PAYMENT_COLLECT_CASH)
    ) {
      throw new ForbiddenException();
    }
  }

  @Get('overview/tours')
  @Permissions([
    PERMISSION.UI_DASHBOARD_TRANSACTIONS,
    PERMISSION.PAYMENT_READ,
    PERMISSION.UI_DASHBOARD_TOURS,
    PERMISSION.TOUR_GET_ALL,
  ])
  @Header('Cache-Control', 'no-store')
  tourRevenue(
    @Query() query: BookingOverviewDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.bookings.getTourRevenue, query, context);
  }

  @Get('bookings/options')
  @Permissions([PERMISSION.UI_DASHBOARD_PAYMENTS, PERMISSION.PAYMENT_READ])
  @Header('Cache-Control', 'no-store')
  options(
    @Query() { search }: PaymentBookingQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
    @UserData() actor: AuthenticatedActor,
  ) {
    this.requireCollectionPermission(actor);

    return requestGrpcRead(
      this.bookings.listPaymentBookings,
      { search },
      context,
    );
  }

  @Get('bookings/:id')
  @Permissions([PERMISSION.UI_DASHBOARD_PAYMENTS, PERMISSION.PAYMENT_READ])
  @Header('Cache-Control', 'no-store')
  balance(
    @Param('id', ParseUUIDPipe) id: string,
    @ReadGrpcContext() context: GrpcReadContext,
    @UserData() actor: AuthenticatedActor,
  ) {
    if (!actor.permissions.includes(PERMISSION.PAYMENT_VOID_CASH)) {
      this.requireCollectionPermission(actor);
    }

    return requestGrpcRead(this.bookings.getBookingBalance, { id }, context);
  }

  @Post(':paymentId/reissue')
  @Permissions([
    PERMISSION.UI_DASHBOARD_PAYMENTS,
    PERMISSION.PAYMENT_READ,
    PERMISSION.PAYMENT_CREATE,
  ])
  reissue(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() { expiresInMinutes }: ReissuePaymentDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException('Missing Idempotency-Key');
    }

    return requestGrpc(
      this.bookings.reissueBookingPayment,
      {
        paymentId,
        expiresInMinutes,
        actorUserId: actor.userId,
        idempotencyKey,
      },
      { processId, retryOwned: true },
    );
  }

  @Post('cash')
  @Permissions([
    PERMISSION.UI_DASHBOARD_PAYMENTS,
    PERMISSION.PAYMENT_READ,
    PERMISSION.PAYMENT_COLLECT_CASH,
  ])
  collectCash(
    @Body()
    {
      bookingId,
      paymentType,
      amount,
      occurredAt,
      note,
      replacePaymentId,
    }: CollectCashDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException('Missing Idempotency-Key');
    }

    if (
      replacePaymentId &&
      !actor.permissions.includes(PERMISSION.PAYMENT_CANCEL)
    ) {
      throw new ForbiddenException();
    }

    return requestGrpc(
      this.bookings.createBookingPayment,
      {
        bookingId,
        paymentType,
        amount,
        cash: { occurredAt, note: note?.trim() || undefined, replacePaymentId },
        actorUserId: actor.userId,
        idempotencyKey,
      },
      { processId, retryOwned: true },
    );
  }

  @Post()
  @Permissions([
    PERMISSION.UI_DASHBOARD_PAYMENTS,
    PERMISSION.PAYMENT_READ,
    PERMISSION.PAYMENT_CREATE,
  ])
  create(
    @Body()
    { bookingId, paymentType, amount, expiresInMinutes }: CreatePaymentDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException('Missing Idempotency-Key');
    }

    return requestGrpc(
      this.bookings.createBookingPayment,
      {
        bookingId,
        paymentType,
        amount,
        expiresInMinutes,
        actorUserId: actor.userId,
        idempotencyKey,
      },
      { processId, retryOwned: true },
    );
  }
}
