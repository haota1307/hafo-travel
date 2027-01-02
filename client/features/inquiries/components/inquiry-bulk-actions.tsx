"use client";

import {
  CircleArrowUp,
  Eye,
  Pencil,
  Trash2,
  UserRoundCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DashboardBulkActions,
  ExportSelectedButton,
} from "@/features/dashboard/components/dashboard-bulk-actions";
import type { Table } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { BulkChoiceMenu } from "@/features/dashboard/components/bulk-choice-menu";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { selectionExport } from "@/features/dashboard/selection-export";
import { formatDateTime } from "@/lib/format-date-time";
import { useUpdateInquiries, type InquiryReader } from "../inquiries.queries";
import {
  InquiryStatusSchema,
  type Inquiry,
  type UpdateInquiriesInput,
} from "../inquiries.schema";

const maxBulkIds = 100;

export function InquiryBulkActions({
  table,
  selected,
  columnLabels,
  reader,
  canEdit,
  canDelete,
  onDelete,
  openRecord,
  ownerOptions,
  retreatLabels,
}: {
  table: Table<Inquiry>;
  selected: Inquiry[];
  columnLabels: Record<string, string>;
  reader: InquiryReader;
  canEdit: boolean;
  canDelete: boolean;
  onDelete: (rows: Inquiry[]) => void;
  openRecord: (id: string, mode?: "edit" | "view") => void;
  ownerOptions: { value: string; label: string }[];
  retreatLabels: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("dashboardCommon");
  const { container } = useDashboardLayout();
  const update = useUpdateInquiries(reader);
  const ids = selected.map((row) => row.id);
  const exceedsUpdateLimit = ids.length > maxBulkIds;
  const updateLimit = t("inquiry.bulkLimit", { count: maxBulkIds });

  function apply(input: UpdateInquiriesInput) {
    update.mutate(input, {
      onSuccess: ({ updated }) => {
        table.resetRowSelection();
        toast.add({
          type: "success",
          title: t("inquiry.bulkSaved", { count: updated }),
        });
      },
      onError: () =>
        toast.add({ type: "error", title: t("inquiry.saveFailed") }),
    });
  }

  function exportSelected() {
    selectionExport(
      table,
      selected,
      columnLabels,
      {
        name: (row) => row.name,
        email: (row) => row.email ?? "",
        phoneNumber: (row) => row.phoneNumber ?? "",
        retreatSlug: (row) =>
          retreatLabels.get(row.retreatSlug ?? "") ?? row.retreatSlug ?? "",
        ownerName: (row) => row.ownerName ?? "",
        createdAt: (row) => formatDateTime(row.createdAt),
        status: (row) => t(`statuses.${row.status}`),
      },
      (row) => row.id,
    ).download("inquiries");
  }

  return (
    <DashboardBulkActions
      table={table}
      section="inquiries"
      count={selected.length}
    >
      {selected.length === 1 && (
        <LabeledTooltip label={t("inquiry.view")} portalContainer={container}>
          <Button
            aria-label={t("inquiry.view")}
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => openRecord(ids[0])}
          >
            <Eye />
          </Button>
        </LabeledTooltip>
      )}
      {canEdit && selected.length === 1 && (
        <LabeledTooltip label={t("inquiry.edit")} portalContainer={container}>
          <Button
            aria-label={t("inquiry.edit")}
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => openRecord(ids[0], "edit")}
          >
            <Pencil />
          </Button>
        </LabeledTooltip>
      )}
      {canDelete && (
        <LabeledTooltip
          label={exceedsUpdateLimit ? updateLimit : t("inquiry.delete")}
          portalContainer={container}
        >
          <Button
            aria-label={t("inquiry.delete")}
            variant="destructive"
            size="icon"
            className="size-8"
            disabled={update.isPending || exceedsUpdateLimit}
            onClick={() => onDelete(selected)}
          >
            <Trash2 />
          </Button>
        </LabeledTooltip>
      )}
      {canEdit && (
        <>
          <BulkChoiceMenu
            label={exceedsUpdateLimit ? updateLimit : common("updateStatus")}
            icon={<CircleArrowUp />}
            choices={InquiryStatusSchema.options.map((value) => ({
              value,
              label: t(`statuses.${value}`),
            }))}
            disabled={update.isPending || exceedsUpdateLimit}
            onSelect={(status) => apply({ ids, status })}
          />
          <BulkChoiceMenu
            label={exceedsUpdateLimit ? updateLimit : t("assignOwner")}
            icon={<UserRoundCheck />}
            choices={[{ value: "", label: t("unassigned") }, ...ownerOptions]}
            disabled={update.isPending || exceedsUpdateLimit}
            onSelect={(ownerUserId) => apply({ ids, ownerUserId })}
          />
          {exceedsUpdateLimit && (
            <span role="status" className="hidden text-sm sm:inline">
              {updateLimit}
            </span>
          )}
        </>
      )}
      <ExportSelectedButton
        disabled={update.isPending}
        onClick={exportSelected}
      />
    </DashboardBulkActions>
  );
}
