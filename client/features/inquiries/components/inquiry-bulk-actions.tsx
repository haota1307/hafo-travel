"use client";

import {
  CircleArrowUp,
  Eye,
  Pencil,
  Trash2,
  Download,
  UserRoundCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import type { Table } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { BulkChoiceMenu } from "@/features/dashboard/components/bulk-choice-menu";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { downloadCsv } from "@/lib/download-csv";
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
  reader: InquiryReader;
  canEdit: boolean;
  canDelete: boolean;
  onDelete: (rows: Inquiry[]) => void;
  openRecord: (id: string, mode?: "edit" | "view") => void;
  ownerOptions: { value: string; label: string }[];
  retreatLabels: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("template");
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
    const fields = [
      {
        id: "name",
        label: t("primary.inquiries"),
        value: (row: Inquiry) => row.name,
      },
      {
        id: "email",
        label: t("fields.email"),
        value: (row: Inquiry) => row.email ?? "",
      },
      {
        id: "phoneNumber",
        label: t("fields.phoneNumber"),
        value: (row: Inquiry) => row.phoneNumber ?? "",
      },
      {
        id: "retreatSlug",
        label: t("fields.tour"),
        value: (row: Inquiry) =>
          retreatLabels.get(row.retreatSlug ?? "") ?? row.retreatSlug ?? "",
      },
      {
        id: "ownerName",
        label: t("fields.owner"),
        value: (row: Inquiry) => row.ownerName ?? "",
      },
      {
        id: "createdAt",
        label: t("fields.date"),
        value: (row: Inquiry) => formatDateTime(row.createdAt),
      },
      {
        id: "status",
        label: t("status"),
        value: (row: Inquiry) => t(`statuses.${row.status}`),
      },
    ].filter(({ id }) => table.getColumn(id)?.getIsVisible());

    downloadCsv("inquiries", [
      ["ID", ...fields.map(({ label }) => label)],
      ...selected.map((row) => [
        row.id,
        ...fields.map(({ value }) => value(row)),
      ]),
    ]);
    table.resetRowSelection();
  }

  return (
    <DataTableBulkActions
      container={container}
      count={selected.length}
      entity={t("bulkEntity", { section: "inquiries", count: selected.length })}
      onClear={() => table.resetRowSelection()}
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
      <LabeledTooltip label={t("exportSelected")} portalContainer={container}>
        <Button
          variant="outline"
          size="icon"
          className="size-8"
          disabled={update.isPending}
          aria-label={t("exportSelected")}
          onClick={exportSelected}
        >
          <Download />
        </Button>
      </LabeledTooltip>
    </DataTableBulkActions>
  );
}
