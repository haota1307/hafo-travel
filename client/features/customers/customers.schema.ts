import { z } from "zod";

import {
  AccountInvitationSchema,
  CustomerSupportStaffSchema,
  InviteUserFormSchema,
  SupportStaffAssignmentSchema,
  UserStatusSchema,
} from "@/features/users/users.schema";

export const InviteCustomerSchema = InviteUserFormSchema.omit({ roleId: true });

export type InviteCustomerForm = z.infer<typeof InviteCustomerSchema>;

export const CustomerAccountSchema = z.object({
  userId: z.string().min(1),
  fullName: z.string(),
  email: z.string(),
  phoneNumber: z.string().optional(),
  ...SupportStaffAssignmentSchema.shape,
  status: UserStatusSchema,
  ...AccountInvitationSchema.shape,
  createdAt: z.iso.datetime(),
});

export const CustomerSupportStaffListSchema = z.object({
  items: z.array(CustomerSupportStaffSchema),
});

export const CustomerListSchema = z.object({
  customers: z.array(CustomerAccountSchema),
  statusCounts: z
    .array(
      z.object({
        status: UserStatusSchema,
        count: z.number().int().nonnegative(),
      }),
    )
    .default([]),
  total: z.number().int().nonnegative(),
});

export type CustomerAccount = z.infer<typeof CustomerAccountSchema>;

export type CustomerListParams = {
  page: number;
  limit: number;
  search: string;
  statuses: string[];
  sort?: { sortBy: string; sortOrder: "asc" | "desc"; locale: string };
};
