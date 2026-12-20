import {
  Body,
  Controller,
  HttpCode,
  Inject,
  type OnModuleInit,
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
import { SyncTransactionsDto } from '@common/interfaces/gateway/payment/payment-request.dto';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';
import { requestGrpc } from '@common/utils/rpc.util';

const MANUAL_SYNC_TIMEOUT_MS = 120_000;

@ApiTags('Payments')
@Authorization({ secured: true })
@Permissions([
  PERMISSION.UI_DASHBOARD_TRANSACTIONS,
  PERMISSION.PAYMENT_READ,
  PERMISSION.PAYMENT_SYNC,
])
@Controller('payments/transactions')
export class PaymentSyncController implements OnModuleInit {
  private payments: PaymentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE)
    private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.payments =
      this.client.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  @Post('sync')
  @HttpCode(200)
  @ApiOperation({ summary: 'Đồng bộ giao dịch theo khoảng thời gian' })
  sync(
    @Body() { from, to }: SyncTransactionsDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.payments.syncTransactions,
      { actorUserId: actor.userId, from, to },
      { processId },
      MANUAL_SYNC_TIMEOUT_MS,
    );
  }
}
