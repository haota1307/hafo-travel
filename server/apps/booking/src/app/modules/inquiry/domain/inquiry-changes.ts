import type { InquiryEntity } from '@common/entities/inquiry.entity';
import type { AuditField } from '@common/interfaces/grpc/audit/v1/audit';

const processingFields = [
  'status',
  'ownerUserId',
  'followUp',
  'note',
  'ownerName',
] as const;

type InquiryProcessingFields = Pick<
  InquiryEntity,
  (typeof processingFields)[number]
>;

export type InquiryChanges = Partial<InquiryProcessingFields>;

export function inquiryAuditFields(
  current: InquiryProcessingFields,
  changes: InquiryChanges,
) {
  const fields: AuditField[] = [];

  for (const name of processingFields) {
    const before = current[name];
    const after = changes[name];

    if (after === undefined || before === after) {
      continue;
    }
    if (name === 'ownerName' && changes.ownerUserId !== current.ownerUserId) {
      continue;
    }

    fields.push(
      name === 'status' || name === 'ownerUserId'
        ? { name, before: before ?? undefined, after: after ?? undefined }
        : { name },
    );
  }

  return fields;
}

export function inquiryUpdateNotification(
  current: InquiryProcessingFields,
  {
    status = current.status,
    ownerUserId = current.ownerUserId,
    followUp = current.followUp,
  }: InquiryChanges,
) {
  if (status === 'closed') {
    return current.status === 'closed' ? undefined : 'COMPLETE';
  }
  if (current.ownerUserId !== ownerUserId) {
    return ownerUserId ? 'ASSIGN' : 'UNASSIGN';
  }
  if (current.followUp && current.followUp !== followUp) {
    return 'RESCHEDULE';
  }

  return undefined;
}
