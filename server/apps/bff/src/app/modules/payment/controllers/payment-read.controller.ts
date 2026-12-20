import {
  BadGatewayException,
  ConflictException,
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  ListTransactionsQueryDto,
  ListPaymentsQueryDto,
  PaymentOverviewDto,
  PaymentPaginationDto,
} from '@common/interfaces/gateway/payment/payment-request.dto';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';
import {
  requestGrpcRead,
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

@ApiTags('Payments')
@Authorization({ secured: true })
@Permissions([PERMISSION.UI_DASHBOARD_PAYMENTS, PERMISSION.PAYMENT_READ])
@Controller('payments')
export class PaymentReadController implements OnModuleInit {
  private payments: PaymentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE)
    private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.payments =
      this.client.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Tra cứu danh sách yêu cầu thanh toán' })
  listPayments(
    @Query() query: ListPaymentsQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.payments.listPayments, query, context);
  }

  @Get('bookings/:id/requests')
  @Permissions([
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_GET_ALL,
    PERMISSION.UI_DASHBOARD_PAYMENTS,
    PERMISSION.PAYMENT_READ,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Tra cứu yêu cầu thanh toán của đơn đặt tour' })
  listBookingPayments(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Query() { page, limit }: PaymentPaginationDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.payments.listBookingPayments,
      { bookingId, page, limit },
      context,
    );
  }

  @Get('overview')
  @Permissions([PERMISSION.UI_DASHBOARD_TRANSACTIONS, PERMISSION.PAYMENT_READ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Thực thu theo kỳ' })
  getPaymentOverview(
    @Query() query: PaymentOverviewDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.payments.getPaymentOverview, query, context);
  }

  @Get('transactions')
  @Permissions([PERMISSION.UI_DASHBOARD_TRANSACTIONS, PERMISSION.PAYMENT_READ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Tra cứu danh sách giao dịch nhận tiền',
  })
  listTransactions(
    @Query() query: ListTransactionsQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.payments.listTransactions, query, context);
  }

  @Get('transactions/:transactionId')
  @Permissions([PERMISSION.UI_DASHBOARD_TRANSACTIONS, PERMISSION.PAYMENT_READ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Tra cứu giao dịch nhận tiền' })
  getTransaction(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.payments.getTransaction,
      { transactionId },
      context,
    );
  }

  @Get(':paymentId/activity')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Xem giao dịch và lịch sử của yêu cầu thanh toán' })
  async getPaymentActivity(
    @UserData() actor: AuthenticatedActor,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const activity = await requestGrpcReadData(
      this.payments.getPaymentActivity,
      { paymentId },
      context,
    );

    return actor.permissions.includes(PERMISSION.UI_DASHBOARD_TRANSACTIONS)
      ? activity
      : { ...activity, transactions: [] };
  }

  @Get(':paymentId/qr')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Tải mã QR chuyển khoản đang chờ thanh toán' })
  async getQr(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @ReadGrpcContext() context: GrpcReadContext,
    @Res() response: Response,
  ) {
    const payment = await requestGrpcReadData(
      this.payments.getPayment,
      { paymentId },
      context,
    );
    const url = payment.bankTransfer?.qrCodeUrl;

    if (
      payment.status !== 'PENDING' ||
      !url?.startsWith('https://vietqr.app/img?')
    ) {
      throw new ConflictException('QR_UNAVAILABLE');
    }

    const image = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    }).catch(() => null);
    const type = image?.headers.get('Content-Type')?.split(';')[0];

    if (
      !image?.ok ||
      !type ||
      !['image/png', 'image/jpeg', 'image/webp'].includes(type)
    ) {
      throw new BadGatewayException('QR_UNAVAILABLE');
    }

    response.type(type).send(Buffer.from(await image.arrayBuffer()));
  }

  @Get(':paymentId')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Tra cứu yêu cầu thanh toán' })
  getPayment(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.payments.getPayment, { paymentId }, context);
  }
}
