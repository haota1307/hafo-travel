import {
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
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { ListTransactionsQueryDto } from '@common/interfaces/gateway/payment/payment-request.dto';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';
import { requestGrpcRead, type GrpcReadContext } from '@common/utils/rpc.util';

@ApiTags('Payments')
@Authorization({ secured: true })
@Permissions([PERMISSION.PAYMENT_READ])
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

  @Get('transactions')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Tra cứu danh sách giao dịch nhận tiền theo trạng thái',
  })
  listTransactions(
    @Query() { status, page, limit }: ListTransactionsQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.payments.listTransactions,
      { status, page, limit },
      context,
    );
  }

  @Get('transactions/:transactionId')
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
