import { useTranslations } from "next-intl";
import { ArrowUpRight, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageError } from "@/components/shared/page-error";
import {
  DashboardSheet,
  DashboardSheetBody,
  DashboardSheetHeader,
  DashboardSheetFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { Link } from "@/i18n/navigation";
import { formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import type { KnowledgeItem, KnowledgeDraft } from "../knowledge.schema";
import { useKnowledgeDetail } from "../knowledge.queries";
import { KnowledgeStatus, type KnowledgeAction } from "./knowledge-list";
import { KnowledgeForm } from "./knowledge-form";

type DetailProps = {
  item: KnowledgeItem;
  content: string;
  canEdit: boolean;
  canDelete: boolean;
  pending: boolean;
  onAction: (action: KnowledgeAction, item: KnowledgeItem) => void;
  onClose: () => void;
};

type SheetProps = Omit<DetailProps, "item" | "content"> & {
  actorId: string;
  id?: string;
  editing: boolean;
  onSubmit: (draft: KnowledgeDraft) => void;
};

export function KnowledgeSheet({
  actorId,
  id,
  editing,
  onSubmit,
  ...props
}: SheetProps) {
  const t = useTranslations("Knowledge");
  const detail = useKnowledgeDetail(actorId, id);
  const item = detail.data?.item;
  const { pending, onAction, onClose, canDelete, canEdit } = props;

  return (
    <DashboardSheet pending={pending} onClose={onClose}>
      <DashboardSheetHeader
        description={t(
          item && item.kind !== "manual" ? "sources" : "documents",
        )}
        title={item?.title ?? t(id ? "loading" : "add")}
        badge={item && <KnowledgeStatus status={item.status} />}
      />
      {!id ? (
        <DashboardSheetBody>
          <KnowledgeForm
            pending={pending}
            onCancel={onClose}
            onSubmit={onSubmit}
          />
        </DashboardSheetBody>
      ) : detail.isError ? (
        <PageError
          status={
            detail.error instanceof HttpError ? detail.error.status : undefined
          }
          onRetry={() => detail.refetch()}
          retrying={detail.isFetching}
        />
      ) : (
        item &&
        detail.data &&
        (editing && canEdit && item.kind === "manual" ? (
          <DashboardSheetBody>
            <KnowledgeForm
              pending={pending}
              initial={{
                title: item.title,
                content: detail.data.content,
                locale: item.locale,
              }}
              onSubmit={onSubmit}
              onCancel={() => onAction("view", item)}
              footerStart={
                canDelete && (
                  <DeleteButton
                    pending={pending}
                    onClick={() => onAction("delete", item)}
                  />
                )
              }
            />
          </DashboardSheetBody>
        ) : (
          <KnowledgeDetails
            {...props}
            item={item}
            content={detail.data.content}
          />
        ))
      )}
    </DashboardSheet>
  );
}

export function KnowledgeDetails({
  item,
  content,
  canEdit,
  canDelete,
  pending,
  onAction,
  onClose,
}: DetailProps) {
  const t = useTranslations("Knowledge");
  const manual = item.kind === "manual";
  const action = manual
    ? item.status === "ready"
      ? "disable"
      : "enable"
    : "sync";

  return (
    <>
      <DashboardSheetBody>
        <DetailList
          items={[
            { label: t("language"), value: t(`languages.${item.locale}`) },
            { label: t("chunks"), value: item.chunks },
            {
              label: t(manual ? "updated" : "synced"),
              value: formatDateTime(item.updatedAt),
            },
          ]}
        />
        {!manual && item.path && (
          <Link
            className="inline-flex items-center gap-1 self-start font-medium text-primary hover:text-table-action"
            href={item.path}
            locale={item.locale}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("original")}
            <ArrowUpRight className="size-4" />
          </Link>
        )}
        <div className="space-y-2">
          <h3 className="font-semibold">{t("content")}</h3>
          <p className="whitespace-pre-wrap text-sm leading-relaxed wrap-anywhere">
            {content || t("empty")}
          </p>
        </div>
      </DashboardSheetBody>
      <DashboardSheetFooter
        start={
          manual &&
          canDelete && (
            <DeleteButton
              onClick={() => onAction("delete", item)}
              pending={pending}
            />
          )
        }
      >
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onClose}
        >
          {t("close")}
        </Button>
        {manual && canEdit && (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onAction("edit", item)}
          >
            <Pencil />
            {t("edit")}
          </Button>
        )}
        {canEdit && (
          <Button
            type="button"
            disabled={pending}
            onClick={() => onAction(action, item)}
          >
            {!manual && <RefreshCw />}
            {t(action)}
          </Button>
        )}
      </DashboardSheetFooter>
    </>
  );
}

function DeleteButton({
  onClick,
  pending,
}: {
  onClick: () => void;
  pending: boolean;
}) {
  const t = useTranslations("Knowledge");

  return (
    <Button
      type="button"
      variant="destructive"
      disabled={pending}
      onClick={onClick}
    >
      <Trash2 />
      {t("delete")}
    </Button>
  );
}
