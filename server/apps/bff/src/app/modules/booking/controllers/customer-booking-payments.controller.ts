import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { CatalogLocaleQueryDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  CreateCustomerBookingPaymentDto,
  UpdateCustomerBookingPaymentDto,
} from '@common/interfaces/gateway/booking/customer-booking-payment.dto';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { IdempotencyKey } from '@bff/common/decorators/idempotency-key.decorator';
import { sendTransferQr } from '@bff/payment/transfer-qr';

const paymentActions = {
  Reissue: 'reissue',
  SwitchToFull: 'switch-to-full',
} as const;

@ApiTags('Customer bookings')
@Authorization({ secured: true })
@Controller('account/bookings/:bookingId/payments')
export class CustomerBookingPaymentsController implements OnModuleInit {
  private bookings: BookingServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.bookings =
      this.client.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  create(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body() { choice }: CreateCustomerBookingPaymentDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException('Missing Idempotency-Key');
    }

    return requestGrpc(
      this.bookings.createCustomerBookingPayment,
      {
        bookingId,
        choice,
        locale,
        customerUserId: actor.userId,
        idempotencyKey,
      },
      { processId, retryOwned: true },
    ).pipe(
      map(({ booking, payment, paymentCreating }) => ({
        booking,
        payment,
        paymentCreating,
      })),
    );
  }

  @Get('current')
  @Header('Cache-Control', 'no-store')
  current(
    @Param('bookingId', ParseUUIDPipe) id: string,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.getCurrentCustomerBookingPayment,
      { id, locale, customerUserId: actor.userId },
      context,
    ).pipe(
      map(
        ({
          booking,
          payment,
          paymentCreating,
          paymentNotice,
          canCreate,
          canReissue,
          canSwitchToFull,
          transferNeedsReview,
        }) => ({
          booking,
          payment,
          paymentCreating,
          paymentNotice,
          canCreate,
          canReissue,
          canSwitchToFull,
          transferNeedsReview,
        }),
      ),
    );
  }

  @Post(':paymentId/:action')
  @Header('Cache-Control', 'no-store')
  update(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Param('action', new ParseEnumPipe(paymentActions))
    action: (typeof paymentActions)[keyof typeof paymentActions],
    @Body() body: UpdateCustomerBookingPaymentDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException('Missing Idempotency-Key');
    }

    if (action === paymentActions.SwitchToFull && !body?.confirmed) {
      throw new BadRequestException('Confirmation is required');
    }

    return requestGrpc(
      this.bookings.updateCustomerBookingPayment,
      {
        bookingId,
        paymentId,
        locale,
        action,
        customerUserId: actor.userId,
        idempotencyKey,
      },
      { processId, retryOwned: true },
    ).pipe(map(({ booking, payment }) => ({ booking, payment })));
  }

  @Get(':paymentId')
  @Header('Cache-Control', 'no-store')
  get(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.bookings.getCustomerBookingPayment,
      { bookingId, paymentId, locale, customerUserId: actor.userId },
      context,
    ).pipe(
      map(({ booking, payment, transferNeedsReview }) => ({
        booking,
        payment,
        transferNeedsReview,
      })),
    );
  }

  @Get(':paymentId/qr')
  @Header('Cache-Control', 'no-store')
  async qr(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
    @Res() response: Response,
  ) {
    const { qrImageUrl } = await requestGrpcReadData(
      this.bookings.getCustomerBookingPayment,
      { bookingId, paymentId, locale, customerUserId: actor.userId },
      context,
    );

    await sendTransferQr(qrImageUrl, response);
  }
}
