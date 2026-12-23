"use client";

import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { getPermissionLabel, getRoleName } from "@/features/roles/roles-ui";
import { UserStatusBadge } from "@/features/users/components/user-status-badge";

import { formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import { getAuditActorName, getAuditTargetName } from "../audit-logs-ui";
import {
  isLegacyAuditEvent,
  type AuditCatalogEntry,
  type AuditEvent,
} from "../audit-logs.schema";

type TextChange = { before?: string; after?: string };

function Comparison({
  label,
  before,
  after,
}: {
  label: string;
  before: ReactNode;
  after: ReactNode;
}) {
  const t = useTranslations("auditLogs");

  return (
    <div className="grid gap-2 rounded-lg border p-3">
      <h4 className="text-sm font-medium">{label}</h4>
      <dl className="grid gap-2 sm:grid-cols-2">
        {[
          { label: t("before"), value: before },
          { label: t("after"), value: after },
        ].map(({ label, value }) => (
          <div key={label} className="min-w-0 rounded-md bg-muted/55 p-2.5">
            <dt className="mb-1 text-xs font-medium text-muted-foreground">
              {label}
            </dt>
            <dd className="text-sm break-words whitespace-pre-wrap">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function PermissionList({
  permissions,
  label,
}: {
  permissions: string[];
  label?: string;
}) {
  const t = useTranslations("auditLogs");
  const roles = useTranslations("roles");
  const items = permissions.map((permission) => ({
    permission,
    label: getPermissionLabel(permission, roles),
  }));
  const known = items.filter((item) => item.label !== item.permission);
  const unknownCount = items.length - known.length;

  return (
    <div className="grid gap-1">
      {label && <p className="font-medium">{label}</p>}
      {items.length ? (
        <ul className="list-disc space-y-1 ps-4">
          {known.map((item) => (
            <li key={item.permission}>{item.label}</li>
          ))}
          {unknownCount > 0 && (
            <li>{t("unknownPermissions", { count: unknownCount })}</li>
          )}
        </ul>
      ) : (
        <span className="text-muted-foreground">{t("noPermissions")}</span>
      )}
    </div>
  );
}

function TextComparisons({
  fields,
}: {
  fields: { label: string; change: TextChange | undefined }[];
}) {
  const t = useTranslations("auditLogs");

  function textValue(text?: string) {
    if (text === undefined) {
      return t("unavailableValue");
    }

    return text.trim() ? text : t("emptyValue");
  }

  return fields.map(({ label, change }) =>
    change ? (
      <Comparison
        key={label}
        label={label}
        before={textValue(change.before)}
        after={textValue(change.after)}
      />
    ) : null,
  );
}

function AuditEventChanges({
  event,
  entry,
}: {
  event: AuditEvent;
  entry?: AuditCatalogEntry;
}) {
  const t = useTranslations("auditLogs");
  const roles = useTranslations("roles");
  const users = useTranslations("users");
  const format = useFormatter();
  const locale = useLocale();

  if (!isLegacyAuditEvent(event)) {
    function label(key: string) {
      const value = entry?.labels?.[key];

      return value ? (locale === "vi" ? value.vi : value.en) : key;
    }

    function fieldValue(name: string, value?: string) {
      if (value === undefined) {
        return t("unavailableValue");
      }

      if (event.target.type === "refund" && name === "amountVnd") {
        return format.number(Number(value), vndFormatOptions);
      }

      if (event.target.type === "refund" && name === "paidAt") {
        return formatDateTime(value);
      }

      return label(value);
    }

    return event.changes.details.fields.map(({ name, before, after }) =>
      before === undefined && after === undefined ? (
        <p key={name}>{t("fieldUpdated", { field: label(name) })}</p>
      ) : (
        <Comparison
          key={name}
          label={label(name)}
          before={fieldValue(name, before)}
          after={fieldValue(name, after)}
        />
      ),
    );
  }

  const { action, changes } = event;
  const permissionLabel = roles("permissionSummary");
  const roleLabel = users("fields.role");

  switch (action) {
    case "role.create":
    case "role.delete": {
      const created = action === "role.create";
      const snapshot = created ? changes.roleCreated : changes.roleDeleted;
      const fields = [
        {
          label: roles("fields.displayName"),
          value: getRoleName(snapshot, roles, locale),
        },
        {
          label: roles("fields.description"),
          value: snapshot.description || t("emptyValue"),
        },
        {
          label: permissionLabel,
          value: <PermissionList permissions={snapshot.permissions} />,
        },
      ];

      return fields.map(({ label, value }) => (
        <Comparison
          key={label}
          label={label}
          before={created ? t("notCreated") : value}
          after={created ? value : t("deleted")}
        />
      ));
    }
    case "role.update": {
      const changed = changes.roleUpdated;

      return (
        <>
          <TextComparisons
            fields={[
              {
                label: roles("fields.displayNameVi"),
                change: changed.displayNameVi,
              },
              {
                label: roles("fields.displayNameEn"),
                change: changed.displayNameEn,
              },
              {
                label: roles("fields.displayName"),
                change: changed.displayName,
              },
              { label: roles("fields.name"), change: changed.name },
              {
                label: roles("fields.description"),
                change: changed.description,
              },
            ]}
          />
          {changed.status && (
            <Comparison
              label={users("fields.status")}
              before={roles(`statuses.${changed.status.before}`)}
              after={roles(`statuses.${changed.status.after}`)}
            />
          )}
          {changed.permissions && (
            <Comparison
              label={permissionLabel}
              before={
                <PermissionList
                  permissions={changed.permissions.removed}
                  label={t("permissionsRemoved")}
                />
              }
              after={
                <PermissionList
                  permissions={changed.permissions.added}
                  label={t("permissionsAdded")}
                />
              }
            />
          )}
        </>
      );
    }
    case "user.create":
      return (
        <Comparison
          label={roleLabel}
          before={t("notCreated")}
          after={getRoleName(changes.userCreated, roles, locale)}
        />
      );
    case "user.assign_roles": {
      const { before, after } = changes.userRolesAssigned;

      return (
        <Comparison
          label={roleLabel}
          before={
            before ? getRoleName(before, roles, locale) : t("unavailableValue")
          }
          after={getRoleName(after, roles, locale)}
        />
      );
    }
    case "user.update":
      return (
        <>
          <TextComparisons
            fields={[
              {
                label: users("fields.fullName"),
                change: changes.userUpdated.fullName,
              },
              {
                label: users("fields.lastName"),
                change: changes.userUpdated.lastName,
              },
              {
                label: users("fields.firstName"),
                change: changes.userUpdated.firstName,
              },
              {
                label: users("fields.supportStaff"),
                change: changes.userUpdated.supportStaff,
              },
            ]}
          />
          {(
            [
              "avatar",
              "birthDate",
              "phoneNumber",
              "address",
              "supportStaff",
            ] as const
          ).map(
            (field) =>
              !(field === "supportStaff" && changes.userUpdated.supportStaff) &&
              changes.userUpdated[`${field}Changed`] && (
                <p key={field}>
                  {t("fieldUpdated", { field: users(`fields.${field}`) })}
                </p>
              ),
          )}
        </>
      );
    case "user.lock":
    case "user.unlock":
    case "user.delete":
      return (
        <Comparison
          label={users("fields.status")}
          before={<UserStatusBadge status={changes.userStatusChanged.before} />}
          after={
            changes.userStatusChanged.after === "deleted" ? (
              t("deleted")
            ) : (
              <UserStatusBadge status={changes.userStatusChanged.after} />
            )
          }
        />
      );
  }
}

export function AuditLogDetail({
  event,
  onClose,
  entry,
}: {
  entry?: AuditCatalogEntry;
  event: AuditEvent;
  onClose: () => void;
}) {
  const t = useTranslations("auditLogs");
  const roles = useTranslations("roles");
  const locale = useLocale();
  const fields = [
    {
      label: t("fields.module"),
      value: t(
        "modules." +
          (event.module ??
            (event.target.type === "role" ? "roles" : "accounts")),
      ),
    },
    {
      label: t("fields.actorType"),
      value: t("actorTypes." + (event.actor.type ?? "unclassified")),
    },
    ...(event.actor.userId
      ? [{ label: t("fields.actorId"), value: event.actor.userId }]
      : []),
    { label: t("fields.targetId"), value: event.target.id },
    ...(event.target.code
      ? [{ label: t("fields.code"), value: event.target.code }]
      : []),
    ...(event.processId
      ? [{ label: t("fields.processId"), value: event.processId }]
      : []),
    {
      label: t("fields.time"),
      value: formatDateTime(event.occurredAt),
    },
    {
      label: t("fields.actor"),
      value: getAuditActorName(event, t),
    },
    {
      label: t("fields.target"),
      value:
        getAuditTargetName(event, roles, locale) ||
        t(`targets.${event.target.type}`),
    },
  ];

  return (
    <DashboardSheet onClose={onClose}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetDescription>{t("detail")}</SheetDescription>
        <SheetTitle className="text-xl font-semibold">
          {entry
            ? locale === "vi"
              ? entry.vi
              : entry.en
            : t(`actions.${event.action}`)}
        </SheetTitle>
      </SheetHeader>
      <div className="grid gap-5 px-5 pb-6">
        <dl className="divide-y rounded-lg border px-3 text-sm">
          {fields.map(({ label, value }) => (
            <div
              key={label}
              className="grid grid-cols-[minmax(6rem,0.8fr)_minmax(0,1.3fr)] items-baseline gap-3 py-2.5"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-end font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">{t("changes")}</h3>
          <AuditEventChanges event={event} entry={entry} />
        </section>
      </div>
    </DashboardSheet>
  );
}
