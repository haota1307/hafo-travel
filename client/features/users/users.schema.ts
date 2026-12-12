import { z } from "zod";

import { MediaImageSchema } from "@/features/media/media.schema";
import { routing } from "@/i18n/routing";
import { FullNameSchema } from "@/lib/full-name";
import { isPhoneNumber } from "@/lib/phone-number";

import { RoleIdSchema, RoleSummarySchema } from "@/features/roles/roles.schema";

export const UserIdSchema = z.string().regex(/^[a-z\d_-]{1,128}$/i);

export const UserStatusSchema = z.enum(["pending", "active", "locked"]);

export const InvitationDeliverySchema = z.enum(["pending", "sent", "failed"]);

export const AccountInvitationSchema = z.object({
  invitationDelivery: InvitationDeliverySchema.optional(),
  invitationResendAt: z.iso.datetime().optional(),
});

export const accountBatchLimit = 100;

export const AccountBatchResultSchema = z.object({
  updatedCount: z.int().nonnegative(),
});

export const CustomerSupportStaffSchema = z.object({
  userId: UserIdSchema,
  fullName: z.string(),
});

export const SupportStaffAssignmentSchema = z.object({
  supportStaffId: UserIdSchema.optional(),
  supportStaff: CustomerSupportStaffSchema.nullish(),
});

export const InternalUserSchema = z.object({
  userId: UserIdSchema,
  fullName: z.string(),
  email: z.string(),
  avatar: MediaImageSchema.nullish().transform((image) => image ?? undefined),
  birthDate: z.iso.date().optional(),
  phoneNumber: z.string().optional(),
  address: z.string().optional(),
  ...SupportStaffAssignmentSchema.shape,
  role: RoleSummarySchema,
  status: UserStatusSchema,
  ...AccountInvitationSchema.shape,
  accessProtected: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const InternalUsersSchema = z.array(InternalUserSchema);

export const UserListSortSchema = z.object({
  sortBy: z.enum(["name", "email", "role", "status"]),
  sortOrder: z.enum(["asc", "desc"]),
  locale: z.enum(routing.locales),
});

export type UserListSort = z.infer<typeof UserListSortSchema>;

export const UserInvitationResultSchema = z.object({
  user: InternalUserSchema,
  invitationDelivery: InvitationDeliverySchema,
});

export const UserProfileFormSchema = z.object({
  fullName: FullNameSchema,
  birthDate: z.iso
    .date()
    .refine((date) => date <= todayForBirthDate())
    .or(z.literal("")),
  phoneNumber: z.string().trim().refine(isPhoneNumber).or(z.literal("")),
  address: z.string().trim().max(500),
  supportStaffId: UserIdSchema.or(z.literal("")),
});

export function todayForBirthDate() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
}

export const UserRoleFormSchema = z.object({ roleId: RoleIdSchema });

export const InviteUserFormSchema = z.object({
  fullName: FullNameSchema,
  email: z.string().trim().pipe(z.email().max(254)),
  ...UserRoleFormSchema.shape,
});

export type AccountRow = Pick<
  InternalUser,
  | "userId"
  | "fullName"
  | "email"
  | "status"
  | "invitationDelivery"
  | "invitationResendAt"
> & { accessProtected?: boolean; avatar?: InternalUser["avatar"] };

export type InternalUser = z.infer<typeof InternalUserSchema>;

export type UserProfileUpdate = Partial<z.infer<typeof UserProfileFormSchema>>;

export type InviteUserForm = z.infer<typeof InviteUserFormSchema>;

export type UserInvitationResult = z.infer<typeof UserInvitationResultSchema>;
