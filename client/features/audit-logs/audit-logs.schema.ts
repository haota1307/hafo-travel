import { z } from "zod";

import { RoleSummarySchema } from "@/features/roles/roles.schema";
import { UserStatusSchema } from "@/features/users/users.schema";
import { routing } from "@/i18n/routing";

export const AuditModuleSchema = z.enum([
  "roles",
  "accounts",
  "email",
  "settings",
  "content",
  "media",
  "inquiries",
  "tours",
  "departures",
  "bookings",
  "payments",
]);

export const AuditActorTypeSchema = z.enum([
  "staff",
  "customer",
  "guest",
  "system",
  "unclassified",
]);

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
  actions: string[];
  modules?: string[];
  actorTypes?: string[];
  excludeDrafts?: boolean;
  search: string;
  page: number;
  limit: number;
  sort?: z.infer<typeof AuditListSortSchema>;
};

const AuditEventBaseSchema = z.object({
  eventId: z.uuid(),
  occurredAt: z.iso.datetime(),
  module: AuditModuleSchema.optional(),
  processId: z.string().optional(),
  actor: z.object({
    userId: z.string().min(1).optional(),
    type: AuditActorTypeSchema.optional(),
    displayName: z.string().optional(),
  }),
  target: z.object({
    type: z.string().min(1),
    code: z.string().optional(),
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

const LegacyAuditEventSchema = z.discriminatedUnion("action", [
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
        supportStaff: TextChangeSchema.optional(),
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

const label = z.object({ vi: z.string(), en: z.string() });

const entry = label.extend({
  action: z.string(),
  module: AuditModuleSchema,
  target: z.string(),
  labels: z.record(z.string(), label).optional(),
});

const AuditEventSchema = z.union([
  LegacyAuditEventSchema,
  AuditEventBaseSchema.extend({
    action: z
      .string()
      .min(1)
      .refine((value) => !AuditActionSchema.safeParse(value).success),
    changes: z.object({
      details: z.object({
        fields: z.array(TextChangeSchema.extend({ name: z.string() })),
      }),
    }),
  }),
]);

export type AuditCatalogEntry = z.infer<typeof entry>;

export function isLegacyAuditEvent(
  event: AuditEvent,
): event is z.infer<typeof LegacyAuditEventSchema> {
  return !("details" in event.changes);
}

export const AuditPageSchema = z
  .object({
    catalog: z.array(entry).optional(),
    events: z.array(AuditEventSchema),
    total: z.int().nonnegative(),
    actionCounts: z.array(
      z.object({ action: z.string(), count: z.int().nonnegative() }),
    ),
  })
  .refine(({ events, catalog, actionCounts }) => {
    const entries = new Map(catalog?.map((item) => [item.action, item]));

    return (
      events.every((event) => {
        if (isLegacyAuditEvent(event)) {
          return event.target.type === event.action.split(".")[0];
        }

        const definition = entries.get(event.action);

        return (
          definition?.target === event.target.type &&
          definition.module === event.module
        );
      }) &&
      actionCounts.every(
        ({ action }) =>
          entries.has(action) || AuditActionSchema.safeParse(action).success,
      )
    );
  });

export type AuditEvent = z.infer<typeof AuditEventSchema>;
