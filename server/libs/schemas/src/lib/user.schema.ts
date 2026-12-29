import { Prop, Schema } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { isAccountFullNameValid } from '@common/utils/account-name.util';

import { BaseSchema, createSchema } from './base.schema';
import type { EmailDeliveryStatus } from './email-outbox.schema';
import { Role } from './role.schema';

import { mediaImageSchema, type StoredMediaImage } from './media-image.schema';

@Schema({
  timestamps: true,
  collection: 'users',
})
export class User extends BaseSchema {
  @Prop({ type: mediaImageSchema })
  avatar?: StoredMediaImage;

  @Prop({
    type: String,
    trim: true,
    required: function (this: User) {
      return !this.firstName?.trim() && !this.lastName?.trim();
    },
    validate: isAccountFullNameValid,
  })
  fullName?: string;

  @Prop({ type: String })
  firstName?: string;

  @Prop({ type: String })
  lastName?: string;

  @Prop({ type: String, select: false })
  birthDate?: string;

  @Prop({ type: String, select: false })
  phoneNumber?: string;

  @Prop({ type: String, select: false })
  address?: string;

  @Prop({ type: String, select: false })
  supportStaffId?: string;

  @Prop({ type: Number, select: false })
  supportAssignmentRevision?: number;

  @Prop({ type: String, required: true, unique: true })
  email: string;

  @Prop({ type: String })
  userId: string;

  @Prop({ type: String, select: false })
  passwordHash?: string;

  @Prop({ type: String, unique: true, sparse: true, select: false })
  googleSubject?: string;

  @Prop({ type: String })
  credentialVersion?: string;

  @Prop({ type: Date })
  lockedAt?: Date;

  @Prop({ type: Date })
  deletedAt?: Date;

  @Prop({ type: String })
  deletedBy?: string;

  @Prop({ type: String, select: false })
  invitationVersion?: string;

  @Prop({ type: String })
  invitationDelivery?: EmailDeliveryStatus;

  @Prop({ type: Date })
  invitationResendAt?: Date;

  @Prop({ type: Date })
  emailVerifiedAt?: Date;

  @Prop({ type: Boolean, immutable: true, select: false })
  initialAdministrator?: boolean;

  @Prop({
    type: [{ type: Types.ObjectId, ref: 'Role' }],
    required: true,
    validate: {
      validator: (roles: Types.ObjectId[]) =>
        Array.isArray(roles) && roles.length === 1,
      message: 'Exactly one role is required',
    },
  })
  roles: Types.ObjectId[];
}

export const UserModelName = User.name;

export const UserSchema = createSchema(User);

export type UserModel = Model<User>;
export type UserWithRoles = Omit<User, 'roles'> & { roles: Role[] };

export const UserDestination = {
  name: UserModelName,
  schema: UserSchema,
};
