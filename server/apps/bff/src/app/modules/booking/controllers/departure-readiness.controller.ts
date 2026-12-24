import {
  BadRequestException,
  ForbiddenException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { canReadPayments } from '@bff/booking/controllers/booking-payment-access';
import { RESTRICTED_DEPARTURE_TASK_KINDS } from '@common/constants/departure-operation.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { CatalogIdDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  CancelDepartureDto,
  UpdateDepartureTaskDto,
  DepartureTaskDto,
  CompleteDepartureDto,
  ConfirmDepartureDto,
  ReopenDepartureDto,
} from '@common/interfaces/gateway/booking/departure-operation.dto';
import {
  DEPARTURE_READINESS_SERVICE_NAME,
  type DepartureReadinessServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpcReadData,
  requestGrpcData,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';

const detailPermissions = [
  PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
  PERMISSION.DEPARTURE_OPERATION_GET_ALL,
  PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
];

const confirmPermissions = [
  ...detailPermissions,
  PERMISSION.DEPARTURE_OPERATION_CONFIRM,
];

@ApiTags('Departure operations')
@Authorization({ secured: true })
@Controller('departure-operations')
export class DepartureReadinessController implements OnModuleInit {
  private identity: IdentityServiceClient;
  private readiness: DepartureReadinessServiceClient;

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
    this.readiness =
      this.bookingClient.getService<DepartureReadinessServiceClient>(
        DEPARTURE_READINESS_SERVICE_NAME,
      );
  }

  @Get(':id/readiness')
  @Permissions(confirmPermissions)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Check whether a departure can be confirmed' })
  get(
    @Param() { id }: CatalogIdDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.readiness.getDepartureReadiness,
      { id },
      context,
    );
  }

  @Post(':id/confirm')
  @Permissions(confirmPermissions)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirm a departure and close sales' })
  async confirm(
    @Param() { id }: CatalogIdDto,
    @Body() body: ConfirmDepartureDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    await requestGrpcData(
      this.readiness.confirmDeparture,
      {
        id,
        manifestRevision: body.manifestRevision,
        confirmedAbsentCount: body.confirmedAbsentCount,
        actorUserId: actor.userId,
      },
      context,
    );
  }

  @Get(':id/cancellation')
  @Permissions([...detailPermissions, PERMISSION.DEPARTURE_OPERATION_UPDATE])
  @Header('Cache-Control', 'no-store')
  async preview(
    @Param() { id }: CatalogIdDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const impact = await requestGrpcData(
      this.readiness.previewCancellation,
      { id },
      context,
    );

    return canReadPayments(actor)
      ? impact
      : { ...impact, retainedVnd: undefined };
  }

  @Post(':id/cancel')
  @Permissions([...detailPermissions, PERMISSION.DEPARTURE_OPERATION_UPDATE])
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancel(
    @Param() { id }: CatalogIdDto,
    @Body() body: CancelDepartureDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    await requestGrpcData(
      this.readiness.cancelDeparture,
      { ...body, id, actorUserId: actor.userId },
      context,
    );
  }

  private async operatorName(operatorId: string, context: GrpcReadContext) {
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

    return operator.name;
  }

  @Get('tasks/all')
  @Permissions(detailPermissions)
  @Header('Cache-Control', 'no-store')
  async summaries(
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const { items, progress } = await requestGrpcData(
      this.readiness.listDepartureTaskSummaries,
      { canReadPayments: canReadPayments(actor) },
      context,
    );

    return {
      progress: Object.fromEntries(
        (progress ?? []).map(({ departureId, open, overdue }) => [
          departureId,
          { open, overdue },
        ]),
      ),
      items: (items ?? []).map((item) => ({
        ...item,
        mine: item.operatorId === actor.userId,
      })),
    };
  }

  @Post(':id/tasks/new')
  @Permissions([...detailPermissions, PERMISSION.DEPARTURE_OPERATION_UPDATE])
  @HttpCode(HttpStatus.NO_CONTENT)
  async addTask(
    @Param() { id }: CatalogIdDto,
    @Body() task: DepartureTaskDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    if (
      RESTRICTED_DEPARTURE_TASK_KINDS.includes(task.kind) &&
      !canReadPayments(actor)
    ) {
      throw new ForbiddenException();
    }

    const operatorName = await this.operatorName(task.operatorId, context);

    await requestGrpcData(
      this.readiness.addDepartureTask,
      { id, actorUserId: actor.userId, task: { ...task, operatorName } },
      context,
    );
  }

  @Get(':id/tasks')
  @Permissions(detailPermissions)
  @Header('Cache-Control', 'no-store')
  async tasks(
    @UserData() actor: AuthenticatedActor,
    @Param() { id }: CatalogIdDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const {
      items,
      obligations,
      cashReceipts,
      completionRevision,
      needsHandover,
    } = await requestGrpcData(
      this.readiness.listDepartureTasks,
      { id },
      context,
    );

    if (!canReadPayments(actor)) {
      return {
        ...(completionRevision && { completionRevision, needsHandover }),
        items: (items ?? []).filter(
          (item) => !RESTRICTED_DEPARTURE_TASK_KINDS.includes(item.kind),
        ),
      };
    }

    return {
      completionRevision,
      needsHandover,
      items: items ?? [],
      obligations: obligations ?? [],
      cashReceipts: cashReceipts ?? [],
    };
  }

  @Get(':id/tasks/proofs/:proofId')
  @Permissions(detailPermissions)
  @Header('Cache-Control', 'private, no-store')
  proof(
    @UserData() actor: AuthenticatedActor,
    @Param() { id }: CatalogIdDto,
    @Param('proofId', ParseUUIDPipe) proofId: string,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcData(
      this.readiness.getDepartureTaskProof,
      { id, proofId, canReadPayments: canReadPayments(actor) },
      context,
    );
  }

  @Post(':id/tasks')
  @Permissions([...detailPermissions, PERMISSION.DEPARTURE_OPERATION_UPDATE])
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateTask(
    @Param() { id }: CatalogIdDto,
    @Body() body: UpdateDepartureTaskDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const operatorName = body.operatorId
      ? await this.operatorName(body.operatorId, context)
      : undefined;
    await requestGrpcData(
      this.readiness.updateDepartureTask,
      {
        ...body,
        operatorName,
        id,
        actorUserId: actor.userId,
        canReadPayments: canReadPayments(actor),
        canConfirmCosts:
          actor.permissions.includes(PERMISSION.UI_DASHBOARD_TRANSACTIONS) &&
          actor.permissions.includes(PERMISSION.PAYMENT_RECONCILE),
      },
      context,
    );
  }

  @Post(':id/complete')
  @Permissions([...detailPermissions, PERMISSION.DEPARTURE_OPERATION_UPDATE])
  @HttpCode(HttpStatus.NO_CONTENT)
  async complete(
    @Param() { id }: CatalogIdDto,
    @Body() body: CompleteDepartureDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const names = new Map<string, string>();
    const tasks = [];

    if (
      body.hasShortage &&
      body.shortageApproved &&
      (!actor.permissions.includes(PERMISSION.UI_DASHBOARD_TRANSACTIONS) ||
        !actor.permissions.includes(PERMISSION.PAYMENT_RECONCILE))
    ) {
      throw new ForbiddenException();
    }

    for (const task of body.tasks ?? []) {
      if (
        RESTRICTED_DEPARTURE_TASK_KINDS.includes(task.kind) &&
        !canReadPayments(actor)
      ) {
        throw new ForbiddenException();
      }

      const operatorName =
        names.get(task.operatorId) ??
        (await this.operatorName(task.operatorId, context));
      names.set(task.operatorId, operatorName);
      tasks.push({ ...task, operatorName });
    }

    await requestGrpcData(
      this.readiness.completeDeparture,
      {
        ...body,
        shortageApproved: body.hasShortage && body.shortageApproved === true,
        tasks,
        id,
        actorUserId: actor.userId,
      },
      context,
    );
  }

  @Post(':id/reopen-completion')
  @Permissions([...detailPermissions, PERMISSION.DEPARTURE_OPERATION_UPDATE])
  @HttpCode(HttpStatus.NO_CONTENT)
  async reopenCompletion(
    @Param() { id }: CatalogIdDto,
    @Body() { reason }: ReopenDepartureDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    await requestGrpcData(
      this.readiness.reopenDeparture,
      { id, reason, actorUserId: actor.userId, completion: true },
      context,
    );
  }

  @Post(':id/reopen')
  @Permissions([...detailPermissions, PERMISSION.DEPARTURE_OPERATION_REOPEN])
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Reopen a departed trip for attendance' })
  async reopen(
    @Param() { id }: CatalogIdDto,
    @Body() { reason }: ReopenDepartureDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    await requestGrpcData(
      this.readiness.reopenDeparture,
      { id, reason, actorUserId: actor.userId },
      context,
    );
  }
}
