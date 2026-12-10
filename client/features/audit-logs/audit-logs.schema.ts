import { z } from "zod";

import { RoleSummarySchema } from "@/features/roles/roles.schema";
import { UserStatusSchema } from "@/features/users/users.schema";
import { routing } from "@/i18n/routing";

export const AuditActionSchema = z.enum([
  "role.create",
  "role.update",
  "role.delete",
  "user.create",
  "user.update",
  "user.assign_roles",
  "user.lock",
  "user.unlock",
  "user.delete",
]);

export type AuditAction = z.infer<typeof AuditActionSchema>;

export const AuditDateRangeSchema = z
  .object({
    from: z.iso.date().or(z.literal("")),
    to: z.iso.date().or(z.literal("")),
  })
  .refine(({ from, to }) => !from || !to || from <= to)
  .transform(({ from, to }) => ({
    from: from ? new Date(`${from}T00:00:00+07:00`).toISOString() : undefined,
    to: to
      ? new Date(Date.parse(`${to}T00:00:00+07:00`) + 86_400_000).toISOString()
      : undefined,
  }));

export type AuditDateRange = z.input<typeof AuditDateRangeSchema>;

export const AuditListSortSchema = z.object({
  sortBy: z.enum(["action", "target", "actor", "time"]),
  sortOrder: z.enum(["asc", "desc"]),
  locale: z.enum(routing.locales),
});

export type AuditListParams = z.output<typeof AuditDateRangeSchema> & {
  actions: AuditAction[];
  search: string;
  page: number;
  limit: number;
  sort?: z.infer<typeof AuditListSortSchema>;
};

const AuditEventBaseSchema = z.object({
  eventId: z.uuid(),
  occurredAt: z.iso.datetime(),
  actor: z.object({
    userId: z.string().min(1),
    displayName: z.string().optional(),
  }),
  target: z.object({
    type: z.enum(["role", "user"]),
    id: z.string().min(1),
    displayName: z.string().optional(),
    displayNameVi: z.string().optional(),
    displayNameEn: z.string().optional(),
  }),
});

const TextChangeSchema = z.object({
  before: z.string().optional(),
  after: z.string().optional(),
});

const RoleSnapshotSchema = RoleSummarySchema.omit({ id: true }).extend({
  description: z.string(),
  permissions: z.array(z.string()),
});

const AuditEventSchema = z.discriminatedUnion("action", [
  AuditEventBaseSchema.extend({
    action: z.literal("role.create"),
    changes: z.object({ roleCreated: RoleSnapshotSchema }),
  }),
  AuditEventBaseSchema.extend({
    action: z.literal("role.update"),
    changes: z.object({
      roleUpdated: z.object({
        name: TextChangeSchema.optional(),
        description: TextChangeSchema.optional(),
        displayName: TextChangeSchema.optional(),
        displayNameVi: TextChangeSchema.optional(),
        displayNameEn: TextChangeSchema.optional(),
        status: z
          .object({
            before: z.enum(["active", "disabled"]),
            after: z.enum(["active", "disabled"]),
          })
          .optional(),
        permissions: z
          .object({
            added: z.array(z.string()),
            removed: z.array(z.string()),
          })
          .optional(),
      }),
    }),
  }),
  AuditEventBaseSchema.extend({
    action: z.literal("role.delete"),
    changes: z.object({ roleDeleted: RoleSnapshotSchema }),
  }),
  AuditEventBaseSchema.extend({
    action: z.literal("user.create"),
    changes: z.object({ userCreated: RoleSummarySchema }),
  }),
  AuditEventBaseSchema.extend({
    action: z.literal("user.update"),
    changes: z.object({
      userUpdated: z.object({
        fullName: TextChangeSchema.optional(),
        firstName: TextChangeSchema.optional(),
        lastName: TextChangeSchema.optional(),
        avatarChanged: z.boolean().optional(),
        birthDateChanged: z.boolean().optional(),
        phoneNumberChanged: z.boolean().optional(),
        addressChanged: z.boolean().optional(),
        supportStaffChanged: z.boolean().optional(),
      }),
    }),
  }),
  AuditEventBaseSchema.extend({
    action: z.literal("user.assign_roles"),
    changes: z.object({
      userRolesAssigned: z.object({
        before: RoleSummarySchema.optional(),
        after: RoleSummarySchema,
      }),
    }),
  }),
  AuditEventBaseSchema.extend({
    action: z.enum(["user.lock", "user.unlock", "user.delete"]),
    changes: z.object({
      userStatusChanged: z.object({
        before: UserStatusSchema,
        after: UserStatusSchema.or(z.literal("deleted")),
      }),
    }),
  }),
]);

export const AuditPageSchema = z.object({
  events: z.array(AuditEventSchema),
  total: z.int().nonnegative(),
  actionCounts: z.array(
    z.object({ action: AuditActionSchema, count: z.int().nonnegative() }),
  ),
});

export type AuditEvent = z.infer<typeof AuditEventSchema>;
