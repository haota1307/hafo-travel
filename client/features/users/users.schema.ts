import { z } from "zod";

import { MediaImageSchema } from "@/features/media/media.schema";
import { routing } from "@/i18n/routing";
import { isPhoneNumber } from "@/lib/phone-number";

import { RoleIdSchema, RoleSummarySchema } from "@/features/roles/roles.schema";

const NameSchema = z.string().trim().min(1).max(100);

export const UserIdSchema = z.string().regex(/^[a-z\d_-]{1,128}$/i);

export const UserStatusSchema = z.enum(["pending", "active", "locked"]);

export const accountBatchLimit = 100;

export const AccountBatchResultSchema = z.object({
  updatedCount: z.int().nonnegative(),
});

export const CustomerSupportStaffSchema = z.object({
  userId: UserIdSchema,
  firstName: z.string(),
  lastName: z.string(),
});

export const SupportStaffAssignmentSchema = z.object({
  supportStaffId: UserIdSchema.optional(),
  supportStaff: CustomerSupportStaffSchema.nullish(),
});

export const InternalUserSchema = z.object({
  userId: UserIdSchema,
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  avatar: MediaImageSchema.nullish().transform((image) => image ?? undefined),
  birthDate: z.iso.date().optional(),
  phoneNumber: z.string().optional(),
  address: z.string().optional(),
  ...SupportStaffAssignmentSchema.shape,
  role: RoleSummarySchema,
  status: UserStatusSchema,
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
  invitationDelivery: z.enum(["sent", "unconfirmed"]),
});

export const UserNameSchema = z.object({
  firstName: NameSchema,
  lastName: NameSchema,
});

export function getProfileFormSchema(hasLastName: boolean) {
  return UserNameSchema.extend({
    lastName: hasLastName ? NameSchema : NameSchema.or(z.literal("")),
    birthDate: z.iso
      .date()
      .refine((date) => date <= todayForBirthDate())
      .or(z.literal("")),
    phoneNumber: z.string().trim().refine(isPhoneNumber).or(z.literal("")),
    address: z.string().trim().max(500),
    supportStaffId: UserIdSchema.or(z.literal("")),
  });
}

export function todayForBirthDate() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
}

export const UserRoleFormSchema = z.object({ roleId: RoleIdSchema });

export const InviteUserFormSchema = UserNameSchema.extend({
  email: z.string().trim().pipe(z.email().max(254)),
  ...UserRoleFormSchema.shape,
});

export type AccountRow = Pick<
  InternalUser,
  "userId" | "firstName" | "lastName" | "email" | "status"
> & { accessProtected?: boolean; avatar?: InternalUser["avatar"] };

export type InternalUser = z.infer<typeof InternalUserSchema>;

export type UserProfileUpdate = Partial<
  z.infer<ReturnType<typeof getProfileFormSchema>>
>;

export type InviteUserForm = z.infer<typeof InviteUserFormSchema>;

export type UserInvitationResult = z.infer<typeof UserInvitationResultSchema>;
