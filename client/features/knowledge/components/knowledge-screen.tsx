"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { PageHeading } from "@/components/shared/page-heading";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import type { KnowledgePage } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { HttpError } from "@/lib/http";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useKnowledgeList, useKnowledgeWrite } from "../knowledge.queries";
import { KnowledgeList, type KnowledgeAction } from "./knowledge-list";
import { KnowledgeSheet } from "./knowledge-sheet";
import { KnowledgePreview } from "./knowledge-preview";
import type {
  KnowledgeItem,
  KnowledgeChange,
  BulkStatusChange,
} from "../knowledge.schema";

type Confirmation =
  | { action: "delete" | "enable"; item: KnowledgeItem }
  | (BulkStatusChange & { clearSelection: () => void });

export function KnowledgeScreen({
  actorId,
  permissions,
  section,
}: {
  actorId: string;
  permissions: string[];
  section: KnowledgePage;
}) {
  const t = useTranslations("Knowledge");
  const dashboard = useTranslations("dashboard");
  const access = usePagePermissions("knowledge", permissions);
  const list = useKnowledgeList(
    actorId,
    access.canView && section !== "preview",
  );
  const { container } = useDashboardLayout();
  const write = useKnowledgeWrite(actorId);
  const [sheet, setSheet] = useState<{ id?: string; editing: boolean }>();
  const [confirmation, setConfirmation] = useState<Confirmation>();

  function submit(change: KnowledgeChange) {
    if (write.isPending) {
      return;
    }

    write.mutate(change, {
      onSuccess: () => {
        setConfirmation(undefined);

        if (change.action === "save" || change.action === "delete") {
          setSheet(undefined);
        }

        if (
          change.action === "bulkStatus" &&
          confirmation?.action === "bulkStatus"
        ) {
          confirmation.clearSelection();
        }

        toast.add({
          type: "success",
          title:
            change.action === "bulkStatus"
              ? t(`bulk.done.${change.status}`, { count: change.items.length })
              : t(`success.${change.action}`),
        });
      },
      onError: (error) => {
        setConfirmation(undefined);

        if (
          confirmation?.action === "bulkStatus" &&
          error instanceof HttpError &&
          (error.status === 409 || error.status === 404)
        ) {
          confirmation.clearSelection();
          toast.add({ type: "error", title: t("bulk.changed") });

          return;
        }

        toast.add({ type: "error", title: t("failed") });
      },
    });
  }

  function act(action: KnowledgeAction, item: KnowledgeItem) {
    if (write.isPending) {
      return;
    }
    if (action === "view" || action === "edit") {
      setSheet({ id: item.id, editing: action === "edit" });
    } else if (action === "enable" || action === "delete") {
      setConfirmation({ action, item });
    } else {
      submit({ action, id: item.id });
    }
  }

  if (!access.canView) {
    return <PageError status={403} />;
  }

  const title = t(section);
  const description = t(`descriptions.${section}`);

  if (section === "preview") {
    return (
      <>
        <PageHeading title={title} description={description} />
        <KnowledgePreview />
      </>
    );
  }

  const automatic = section === "sources";
  const confirmationLabel =
    confirmation &&
    t(
      confirmation.action === "bulkStatus"
        ? confirmation.status
        : confirmation.action,
    );
  const items =
    list.data?.filter((item) =>
      automatic ? item.kind !== "manual" : item.kind === "manual",
    ) ?? [];

  return (
    <>
      <PageHeading
        title={title}
        description={description}
        action={
          access.canCreate &&
          section === "documents" && (
            <Button
              disabled={write.isPending}
              onClick={() => setSheet({ editing: true })}
            >
              <Plus />
              {t("add")}
            </Button>
          )
        }
      />
      {write.isPending && (
        <p role="status" className="text-muted-foreground">
          {t("busy")}
        </p>
      )}
      {list.isError ? (
        <PageError
          status={
            list.error instanceof HttpError ? list.error.status : undefined
          }
          onRetry={() => list.refetch()}
          retrying={list.isFetching}
        />
      ) : (
        <KnowledgeList
          automatic={automatic}
          loading={list.isPending}
          pending={write.isPending}
          items={items}
          canEdit={access.canEdit}
          canDelete={access.canDelete}
          onAction={act}
          onBulkStatus={(change, clearSelection) =>
            setConfirmation({ ...change, clearSelection })
          }
        />
      )}
      {sheet && (
        <KnowledgeSheet
          actorId={actorId}
          {...sheet}
          pending={write.isPending}
          canEdit={access.canEdit}
          canDelete={access.canDelete}
          onClose={() => setSheet(undefined)}
          onSubmit={(draft) => submit({ action: "save", id: sheet.id, draft })}
          onAction={act}
        />
      )}
      {confirmation && confirmationLabel && (
        <ConfirmDialog
          portalContainer={container}
          title={confirmationLabel}
          description={
            confirmation.action === "bulkStatus"
              ? t(`bulk.confirm.${confirmation.status}`, {
                  count: confirmation.items.length,
                })
              : t(`confirm.${confirmation.action}`, {
                  title: confirmation.item.title,
                })
          }
          cancelLabel={dashboard("cancelEdit")}
          confirmLabel={confirmationLabel}
          confirmVariant={
            confirmation.action === "delete" ? "destructive" : "default"
          }
          pending={write.isPending}
          onCancel={() => setConfirmation(undefined)}
          onConfirm={() =>
            submit(
              confirmation.action === "bulkStatus"
                ? {
                    action: confirmation.action,
                    status: confirmation.status,
                    items: confirmation.items,
                  }
                : { action: confirmation.action, id: confirmation.item.id },
            )
          }
        />
      )}
    </>
  );
}
