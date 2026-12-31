import {
  AUDIT_ACTIONS,
  type AuditAction,
} from '@common/constants/audit.constants';
import type {
  AuditEvent,
  ListAuditEventsResponse,
} from '@common/interfaces/grpc/audit/v1/audit';

function mapAuditEvent(event: AuditEvent) {
  const { eventId, occurredAt, action, actor, target, changes, processId } =
    event;

  return {
    eventId,
    occurredAt,
    action,
    actor: { ...actor, type: actor?.type ?? 'unclassified' },
    processId,
    module: AUDIT_ACTIONS[action as AuditAction].module,
    target,
    changes,
  };
}

export function mapAuditEvents({
  events,
  nextCursor,
  total,
  actionCounts = [],
}: ListAuditEventsResponse) {
  return {
    events: events.map(mapAuditEvent),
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
      actionCounts,
    }),
  };
}
