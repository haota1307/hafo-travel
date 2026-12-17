import {
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  AUDIT_ACTIONS,
  type AuditAction,
} from '@common/constants/audit.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ListAuditEventsRequestDto } from '@common/interfaces/gateway/audit/audit-request.dto';
import {
  AUDIT_SERVICE_NAME,
  type AuditServiceClient,
} from '@common/interfaces/grpc/audit/v1/audit';
import { requestGrpcRead, type GrpcReadContext } from '@common/utils/rpc.util';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';

@ApiTags('Audit')
@Authorization({ secured: true })
@Controller('audit/events')
export class AuditController implements OnModuleInit {
  private audit: AuditServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.AUDIT_SERVICE)
    private readonly auditClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.audit =
      this.auditClient.getService<AuditServiceClient>(AUDIT_SERVICE_NAME);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions([PERMISSION.AUDIT_GET_ALL])
  @ApiOperation({ summary: 'List system audit events' })
  list(
    @Query()
    {
      from,
      to,
      action,
      actions,
      modules,
      actorTypes,
      excludeDrafts,
      search,
      limit,
      page,
      cursor,
      sortBy,
      sortOrder,
      locale,
    }: ListAuditEventsRequestDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.audit.listAuditEvents,
      {
        from,
        to,
        action,
        actions: actions ?? [],
        modules: modules ?? [],
        actorTypes: actorTypes ?? [],
        excludeDrafts,
        search,
        limit,
        page,
        cursor,
        sort: sortBy ? { sortBy, sortOrder, locale } : undefined,
      },
      grpcContext,
    ).pipe(
      map(({ events, nextCursor, total, actionCounts }) => ({
        events: events.map(
          ({
            eventId,
            occurredAt,
            action,
            actor,
            target,
            changes,
            processId,
          }) => ({
            eventId,
            occurredAt,
            action,
            actor: { ...actor, type: actor?.type ?? 'unclassified' },
            processId,
            module: AUDIT_ACTIONS[action as AuditAction].module,
            target,
            changes,
          }),
        ),
        ...(nextCursor && { nextCursor }),
        ...(total !== undefined && {
          total,
          catalog: Object.entries(AUDIT_ACTIONS)
            .filter(([, entry]) => entry.fields)
            .map(([action, { vi, en, labels, target, module }]) => ({
              action,
              vi,
              en,
              labels,
              target,
              module,
            })),
          actionCounts: actionCounts ?? [],
        }),
      })),
    );
  }
}
