import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { CatalogLocaleQueryDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  BookingRefundsDto,
  CreateRefundDto,
  ListRefundsDto,
  VoidRefundDto,
} from '@common/interfaces/gateway/payment/refund-request.dto';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
  type Refund,
} from '@common/interfaces/grpc/payment/v1/payment';
import {
  requestGrpc,
  requestGrpcRead,
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { IdempotencyKey } from '@bff/common/decorators/idempotency-key.decorator';

export const bookingPaymentRead = [
  PERMISSION.UI_DASHBOARD_BOOKINGS,
  PERMISSION.BOOKING_GET_ALL,
  PERMISSION.UI_DASHBOARD_PAYMENTS,
  PERMISSION.PAYMENT_READ,
];

export const refundRead = [
  PERMISSION.UI_DASHBOARD_REFUNDS,
  PERMISSION.REFUND_READ,
];

@ApiTags('Refunds')
@Authorization({ secured: true })
@Controller('payments/refunds')
export class RefundController implements OnModuleInit {
  private bookings: BookingServiceClient;
  private payments: PaymentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE)
    private readonly paymentClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.bookings =
      this.bookingClient.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
    this.payments =
      this.paymentClient.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  @Post()
  @Permissions([...bookingPaymentRead, PERMISSION.REFUND_CREATE])
  create(
    @Body() body: CreateRefundDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException('Missing Idempotency-Key');
    }

    return requestGrpc(
      this.bookings.createBookingRefund,
      {
        ...body,
        actorUserId: actor.userId,
        idempotencyKey,
        attachmentIds: body.attachmentIds ?? [],
      },
      { processId },
    ).pipe(
      map(({ refund, refundableVnd }) => {
        if (!refund) {
          throw new ConflictException(`REFUND_LIMIT_EXCEEDED:${refundableVnd}`);
        }

        return refund;
      }),
    );
  }

  @Get()
  @Permissions([...bookingPaymentRead, ...refundRead])
  @Header('Cache-Control', 'no-store')
  listBookingRefunds(
    @Query() query: BookingRefundsDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.payments.listBookingRefunds, query, context);
  }

  @Get('list')
  @Permissions(refundRead)
  @Header('Cache-Control', 'no-store')
  async listRefunds(
    @Query() { locale, search, ...query }: ListRefundsDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const term = search?.trim();
    const bookingMatches = term
      ? await requestGrpcReadData(
          this.bookings.searchRefundBookingIds,
          { search: term },
          context,
        )
      : undefined;
    const { items, total, createdByOptions } = await requestGrpcReadData(
      this.payments.listRefunds,
      {
        ...query,
        search: term,
        matchingBookingIds: bookingMatches?.bookingIds ?? [],
      },
      context,
    );

    return {
      items: await this.addBookingDetails(items, locale, context),
      total,
      createdByOptions,
    };
  }

  @Get(':refundId')
  @Permissions(refundRead)
  @Header('Cache-Control', 'no-store')
  async get(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const refund = await requestGrpcReadData(
      this.payments.getRefund,
      { refundId },
      context,
    );
    const [detail] = await this.addBookingDetails([refund], locale, context);

    return detail;
  }

  @Post(':refundId/void')
  @HttpCode(200)
  @Permissions([
    PERMISSION.UI_DASHBOARD_REFUNDS,
    PERMISSION.REFUND_READ,
    PERMISSION.REFUND_VOID,
  ])
  voidRefund(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Body() { reason }: VoidRefundDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.payments.voidRefund,
      { refundId, actorUserId: actor.userId, reason },
      { processId },
    );
  }

  private async addBookingDetails(
    refunds: Refund[],
    locale: string,
    context: GrpcReadContext,
  ) {
    if (refunds.length === 0) {
      return [];
    }

    const bookingIds = [...new Set(refunds.map(({ bookingId }) => bookingId))];
    const { items } = await requestGrpcReadData(
      this.bookings.listRefundBookingSummaries,
      { bookingIds, locale },
      context,
    );
    const bookings = new Map(items.map((item) => [item.bookingId, item]));

    return refunds.map((refund) => {
      const booking = bookings.get(refund.bookingId);

      return {
        ...refund,
        customerName: booking?.customerName,
        tourTitle: booking?.tourTitle,
      };
    });
  }
}
