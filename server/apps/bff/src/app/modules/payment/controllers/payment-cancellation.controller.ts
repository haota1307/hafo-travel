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
  BulkCancelPaymentsDto,
  CancelPaymentDto,
} from '@common/interfaces/gateway/payment/payment-request.dto';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';
import { requestGrpc } from '@common/utils/rpc.util';

@ApiTags('Payments')
@Authorization({ secured: true })
@Controller('payments')
export class PaymentCancellationController implements OnModuleInit {
  private payments: PaymentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE)
    private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.payments =
      this.client.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  @Permissions([
    PERMISSION.UI_DASHBOARD_PAYMENTS,
    PERMISSION.PAYMENT_READ,
    PERMISSION.PAYMENT_VOID_CASH,
  ])
  @Post(':paymentId/void-cash')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hủy phiếu thu tiền mặt' })
  voidCashReceipt(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() { reason }: CancelPaymentDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.payments.voidCashReceipt,
      {
        paymentId,
        staff: { actorUserId: actor.userId, reason: reason.trim() },
      },
      { processId },
    );
  }

  @Permissions([
    PERMISSION.UI_DASHBOARD_PAYMENTS,
    PERMISSION.PAYMENT_READ,
    PERMISSION.PAYMENT_CANCEL,
  ])
  @Post('bulk-cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hủy nhiều yêu cầu thanh toán đang chờ' })
  bulkCancel(
    @Body() { paymentIds, reason }: BulkCancelPaymentsDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.payments.bulkCancelPayments,
      {
        paymentIds,
        staff: { actorUserId: actor.userId, reason: reason.trim() },
      },
      { processId },
    );
  }

  @Permissions([
    PERMISSION.UI_DASHBOARD_PAYMENTS,
    PERMISSION.PAYMENT_READ,
    PERMISSION.PAYMENT_CANCEL,
  ])
  @Post(':paymentId/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hủy yêu cầu thanh toán đang chờ' })
  cancel(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() { reason }: CancelPaymentDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.payments.cancelPayment,
      {
        paymentId,
        staff: { actorUserId: actor.userId, reason: reason.trim() },
      },
      { processId },
    );
  }
}
