import { IsObject, IsString, Matches, IsIn, IsUUID } from 'class-validator';

import type { AuditEvent } from '../grpc/audit/v1/audit';

export class AuditSubmissionDto {
  @IsObject()
  event: AuditEvent;
}

export class AuditReceiptDto {
  @IsUUID()
  eventId: string;

  @IsString()
  @Matches(/\S/)
  source: string;

  @Matches(/^[a-f0-9]{64}$/)
  digest: string;

  @IsIn(['stored', 'invalid', 'conflict'])
  result: 'stored' | 'invalid' | 'conflict';
}
