import { Prop, Schema } from '@nestjs/mongoose';
import { SchemaTypes, type Model } from 'mongoose';

import { BaseSchema, createSchema } from './base.schema';

export type AuditActor = {
  userId?: string;
  type?: string;
  displayName?: string;
};

export type AuditDisplayNames = {
  displayName?: string;
  displayNameVi?: string;
  displayNameEn?: string;
};

export type AuditTarget = {
  type: string;
  code?: string;
  id: string;
} & AuditDisplayNames;

export type RoleReference = {
  id: string;
  name: string;
} & AuditDisplayNames;

export type RoleSnapshot = {
  name: string;
  description: string;
  permissions: string[];
} & AuditDisplayNames;

export type TextChange = {
  before?: string;
  after?: string;
};

type PermissionChange = {
  added: string[];
  removed: string[];
};

export type RoleUpdate = {
  status?: TextChange;
  name?: TextChange;
  description?: TextChange;
  permissions?: PermissionChange;
  displayName?: TextChange;
  displayNameVi?: TextChange;
  displayNameEn?: TextChange;
};

type UserRoleChange = {
  before?: RoleReference;
  after?: RoleReference;
};

export type UserUpdate = {
  fullName?: TextChange;
  firstName?: TextChange;
  lastName?: TextChange;
  avatarChanged?: boolean;
  birthDateChanged?: boolean;
  phoneNumberChanged?: boolean;
  addressChanged?: boolean;
  supportStaffChanged?: boolean;
  supportStaff?: TextChange;
};

export type UserStatusChange = {
  before: string;
  after: string;
};

export type AuditChanges = {
  details?: { fields: (TextChange & { name: string })[] };
  roleCreated?: RoleSnapshot;
  roleUpdated?: RoleUpdate;
  roleDeleted?: RoleSnapshot;
  userCreated?: RoleReference;
  userRolesAssigned?: UserRoleChange;
  userUpdated?: UserUpdate;
  userStatusChanged?: UserStatusChange;
};

@Schema({ collection: 'audit_events', autoIndex: true })
export class AuditEvent extends BaseSchema {
  @Prop({ type: String, required: true, unique: true })
  eventId: string;

  @Prop({ type: Number, required: true })
  schemaVersion: number;

  @Prop({ type: String, required: true })
  source: string;

  @Prop({ type: Date, required: true })
  occurredAt: Date;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  actor: AuditActor;

  @Prop({ type: String, required: true })
  action: string;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  target: AuditTarget;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  changes: AuditChanges;

  @Prop({ type: String, required: true })
  processId: string;
}

export const AuditEventModelName = AuditEvent.name;
export const AuditEventSchema = createSchema(AuditEvent);
AuditEventSchema.index({ occurredAt: -1, eventId: -1 });
AuditEventSchema.index({
  'actor.userId': 1,
  occurredAt: -1,
  eventId: -1,
});
AuditEventSchema.index({
  'target.type': 1,
  'target.id': 1,
  occurredAt: -1,
  eventId: -1,
});

export type AuditEventModel = Model<AuditEvent>;

export type AuditEventData = Omit<AuditEvent, keyof BaseSchema>;

export const AuditEventDestination = {
  name: AuditEventModelName,
  schema: AuditEventSchema,
};
