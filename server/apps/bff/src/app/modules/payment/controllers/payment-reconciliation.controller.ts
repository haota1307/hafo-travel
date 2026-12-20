import {
  Body,
  Controller,
  HttpCode,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Post,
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
  ConfirmTransactionDto,
  ResolveTransactionDto,
} from '@common/interfaces/gateway/payment/payment-request.dto';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';
import { requestGrpc } from '@common/utils/rpc.util';

@ApiTags('Payments')
@Authorization({ secured: true })
@Permissions([
  PERMISSION.UI_DASHBOARD_TRANSACTIONS,
  PERMISSION.PAYMENT_READ,
  PERMISSION.PAYMENT_RECONCILE,
])
@Controller('payments/transactions/:transactionId')
export class PaymentReconciliationController implements OnModuleInit {
  private payments: PaymentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE)
    private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.payments =
      this.client.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  @Post('confirm')
  @Permissions([
    PERMISSION.UI_DASHBOARD_TRANSACTIONS,
    PERMISSION.PAYMENT_READ,
    PERMISSION.PAYMENT_RECONCILE,
    PERMISSION.UI_DASHBOARD_PAYMENTS,
  ])
  @HttpCode(200)
  @ApiOperation({ summary: 'Ghép giao dịch và xác nhận thanh toán' })
  confirm(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() { reason, paymentId }: ConfirmTransactionDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.payments.reconcileTransaction,
      {
        transactionId,
        actorUserId: actor.userId,
        reason,
        paymentId,
        action: 'CONFIRMED',
      },
      { processId },
    );
  }

  @Post('resolve')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Đánh dấu giao dịch đã xử lý mà không xác nhận thanh toán',
  })
  resolve(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() { reason }: ResolveTransactionDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.payments.reconcileTransaction,
      {
        transactionId,
        actorUserId: actor.userId,
        reason,
        action: 'RESOLVED',
      },
      { processId },
    );
  }
}
