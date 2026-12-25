"use client";

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";

import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/shared/page-heading";
import { dashboardPath } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useRouter } from "@/i18n/navigation";

import { RoleIdSchema, type Role, type RoleStatus } from "../roles.schema";
import {
  ChangeRoleStatusDialog,
  DeleteRoleDialog,
  type RoleAction,
} from "./role-actions";
import { CreateRoleSheet, RoleDetailSheet } from "./role-sheet";
import { RolesTable } from "./roles-table";

type RoleStatusChange = {
  roles: Role[];
  status: RoleStatus;
  onUpdated?: () => void;
};

export function RolesScreen({
  actorId,
  actorRoleId,
  permissions,
}: {
  actorId: string;
  actorRoleId: string;
  permissions: string[];
}) {
  const t = useTranslations("roles");
  const dashboard = useTranslations("dashboard");
  const params = useSearchParams();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string>();
  const [deleting, setDeleting] = useState<Role>();
  const [statusChange, setStatusChange] = useState<RoleStatusChange>();
  const access = usePagePermissions("roles", permissions);
  const canList = access.canView;
  const canCreate = access.canCreate;
  const canView = access.canViewDetails;
  const canChangeStatus = access.canEdit;
  const canUpdate = canView && canChangeStatus;
  const canDelete = access.canDelete;
  const canViewAccounts = usePagePermissions("users", permissions).canView;
  const allowed = useMemo(
    () => ({
      viewDetails: canView,
      update: canUpdate,
      changeStatus: canChangeStatus,
      delete: canDelete,
    }),
    [canView, canUpdate, canChangeStatus, canDelete],
  );
  const records = params.getAll("record");
  const recordId =
    canView && records.length === 1
      ? RoleIdSchema.safeParse(records[0]).data?.toLowerCase()
      : undefined;

  const openRecord = useCallback(
    (id?: string) => {
      const url = new URL(window.location.href);

      if (id) {
        url.searchParams.set("record", id);
      } else {
        url.searchParams.delete("record");
      }

      router.replace(dashboardPath("roles") + url.search + url.hash, {
        scroll: false,
      });
    },
    [router],
  );

  const handleAction = useCallback(
    (action: RoleAction, role: Role) => {
      if (action === "delete") {
        setDeleting(role);

        return;
      }
      if (action === "enableRole" || action === "disableRole") {
        setStatusChange({
          roles: [role],
          status: action === "enableRole" ? "active" : "disabled",
        });

        return;
      }

      setEditingRoleId(action === "editRole" ? role.id : undefined);
      openRecord(role.id);
    },
    [openRecord],
  );

  return (
    <>
      <PageHeading
        title={dashboard("nav.roles")}
        description={dashboard("descriptions.roles")}
        action={
          canCreate && (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t("add")}
            </Button>
          )
        }
      />
      {canList ? (
        <RolesTable
          actorId={actorId}
          allowed={allowed}
          onAction={handleAction}
          onChangeStatus={(roles, status, onUpdated) =>
            setStatusChange({ roles, status, onUpdated })
          }
        />
      ) : (
        <PageError status={403} description={t("noAccess")} />
      )}
      {creating && canCreate ? (
        <CreateRoleSheet actorId={actorId} onClose={() => setCreating(false)} />
      ) : (
        recordId && (
          <RoleDetailSheet
            onDelete={canDelete ? setDeleting : undefined}
            onEdit={() => setEditingRoleId(recordId)}
            key={recordId}
            actorId={actorId}
            roleId={recordId}
            editing={editingRoleId === recordId}
            canUpdate={canUpdate}
            canViewAccounts={canViewAccounts}
            onCancelEdit={() => setEditingRoleId(undefined)}
            onSaved={() => {
              setEditingRoleId(undefined);

              if (actorRoleId === recordId) {
                router.refresh();
              }
            }}
            onClose={() => {
              setEditingRoleId(undefined);
              openRecord();
            }}
          />
        )
      )}
      {statusChange && canChangeStatus && (
        <ChangeRoleStatusDialog
          actorId={actorId}
          roles={statusChange.roles}
          status={statusChange.status}
          onClose={() => setStatusChange(undefined)}
          onUpdated={() => {
            statusChange.onUpdated?.();
            setStatusChange(undefined);

            if (statusChange.roles.some((role) => role.id === actorRoleId)) {
              router.refresh();
            }
          }}
        />
      )}
      {deleting && canDelete && (
        <DeleteRoleDialog
          actorId={actorId}
          role={deleting}
          onClose={() => setDeleting(undefined)}
          onDeleted={() => {
            setDeleting(undefined);

            if (recordId === deleting.id) {
              setEditingRoleId(undefined);
              openRecord();
            }
          }}
        />
      )}
    </>
  );
}
