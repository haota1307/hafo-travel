"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MapPin, Plus } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { normalizeSearch } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { PublicImage } from "@/features/public-site/components/public-image";
import { useIsMobile } from "@/hooks/use-mobile";
import { getApiErrorCode } from "@/lib/api-error";
import { HttpError } from "@/lib/http";
import { useDestinations, type CatalogReader } from "../destinations.queries";
import type { Destination } from "../destinations.schema";
import { DestinationSheet, DestinationStatus } from "./destination-sheet";

const emptyRows: Destination[] = [];

type Action = "view" | "edit" | "delete";

export function CatalogsScreen({
  reader,
  permissions,
}: {
  reader: CatalogReader;
  permissions: string[];
}) {
  const t = useTranslations("catalogs");
  const dashboard = useTranslations("dashboard");
  const locale = useLocale();
  const mobile = useIsMobile();
  const { container } = useDashboardLayout();
  const access = usePagePermissions("catalogs", permissions);
  const { query, save, remove } = useDestinations(reader, access.canView);
  const rows = query.data ?? emptyRows;
  const [sheet, setSheet] = useState<{ id?: string; editing: boolean }>();
  const [deleting, setDeleting] = useState<Destination>();
  const selected = rows.find((item) => item.id === sheet?.id);
  const primary = locale === "vi" ? "nameVi" : "nameEn";
  const secondary = locale === "vi" ? "nameEn" : "nameVi";
  const labels: Record<string, string> = {
    nameVi: t("nameVi"),
    nameEn: t("nameEn"),
    status: dashboard("status"),
    description: t("notes"),
  };

  function act(action: Action, item: Destination) {
    if (action === "delete") {
      setDeleting(item);

      return;
    }

    setSheet({ id: item.id, editing: action === "edit" });
  }

  const columns: ColumnDef<Destination>[] = [
    ...([primary, secondary] as const).map<ColumnDef<Destination>>((field) => ({
      accessorKey: field,
      enableSorting: true,
      enableHiding: field !== primary,
      header: ({ column }) => (
        <DataTableColumnHeader
          container={container}
          column={column}
          title={labels[field]}
        />
      ),
      cell: ({ row }) => (
        <button
          type="button"
          className="flex max-w-64 items-center gap-2 text-start font-medium hover:text-table-action focus-visible:text-table-action"
          onClick={() => act("view", row.original)}
        >
          {field === primary && row.original.image && (
            <PublicImage
              alt=""
              src={row.original.image}
              className="size-9 shrink-0 rounded-md object-cover"
            />
          )}
          <span className="truncate">{row.original[field]}</span>
        </button>
      ),
    })),
    {
      accessorKey: "description",
      header: labels.description,
      cell: ({ row }) => (
        <div className="max-w-60 truncate">
          {row.original.description || "—"}
        </div>
      ),
    },
    {
      id: "status",
      accessorFn: (item) => (item.active ? "active" : "inactive"),
      header: labels.status,
      filterFn: (row, id, values: string[]) =>
        values.includes(row.getValue(id)),
      cell: ({ row }) => <DestinationStatus active={row.original.active} />,
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      meta: { className: "w-10 text-end" },
      header: () => <span className="sr-only">{dashboard("detail")}</span>,
      cell: ({ row }) => (
        <DataTableRowActionsMenu<Action>
          container={container}
          label={t("actions", { name: row.original[primary] })}
          actions={[
            { id: "view", label: dashboard("viewDetails") },
            ...(access.canEdit
              ? [{ id: "edit" as const, label: t("edit") }]
              : []),
            ...(access.canDelete
              ? [
                  {
                    id: "delete" as const,
                    label: t("delete"),
                    destructive: true,
                  },
                ]
              : []),
          ]}
          onAction={(action) => act(action, row.original)}
        />
      ),
    },
  ];
  const table = useDataTable({
    columns,
    data: rows,
    getRowId: (item) => item.id,
    globalFilterFn: (row, _id, value) =>
      normalizeSearch(row.original.nameVi + " " + row.original.nameEn).includes(
        normalizeSearch(String(value)),
      ),
  });

  return (
    <section className="space-y-6">
      <PageHeading
        title={dashboard("nav.catalogs")}
        description={t("description")}
        action={
          access.canCreate && (
            <Button onClick={() => setSheet({ editing: true })}>
              <Plus />
              {t("add")}
            </Button>
          )
        }
      />
      <Separator />
      <Tabs
        defaultValue="destinations"
        orientation={mobile ? "horizontal" : "vertical"}
        className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-[9.5rem_minmax(0,1fr)] md:gap-8 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-12"
      >
        <TabsList
          aria-label={dashboard("nav.catalogs")}
          className="w-full justify-start gap-1 bg-transparent p-0 group-data-horizontal/tabs:h-auto md:sticky md:top-20 md:self-start"
        >
          <TabsTrigger
            value="destinations"
            className="min-h-9 min-w-0 gap-2 border-transparent px-2 text-center text-xs font-medium whitespace-normal hover:bg-muted/60 group-data-[variant=default]/tabs-list:data-active:shadow-none data-active:bg-muted md:w-full md:justify-start md:px-3 md:text-left md:text-sm dark:data-active:border-transparent dark:data-active:bg-muted"
          >
            <MapPin />
            {t("tab")}
          </TabsTrigger>
        </TabsList>
        <TabsContent
          value="destinations"
          className="min-w-0 space-y-4"
          aria-busy={query.isFetching}
        >
          <h2 className="text-lg font-semibold">{t("tab")}</h2>
          {query.isError && !query.data ? (
            <PageError
              status={
                query.error instanceof HttpError
                  ? query.error.status
                  : undefined
              }
              description={t("loadFailed")}
              onRetry={() => query.refetch()}
              retrying={query.isFetching}
            />
          ) : (
            <>
              <DataTableToolbar
                table={table}
                container={container}
                label={(id) => labels[id]}
                searchPlaceholder={t("search")}
                filters={[
                  {
                    columnId: "status",
                    title: labels.status,
                    options: [
                      { value: "active", label: t("active") },
                      { value: "inactive", label: t("inactive") },
                    ],
                  },
                ]}
              />
              <DataTableGrid
                table={table}
                empty={
                  query.isLoading ? (
                    <p role="status">{t("loading")}</p>
                  ) : rows.length ? (
                    dashboard("noResults")
                  ) : (
                    t("empty")
                  )
                }
              />
              <DataTablePagination table={table} container={container} />
            </>
          )}
        </TabsContent>
      </Tabs>
      {sheet && (sheet.id ? selected : access.canCreate) && (
        <DestinationSheet
          key={String(sheet.editing)}
          destination={selected}
          editing={sheet.editing && (!selected || access.canEdit)}
          canUpload={permissions.includes("media.upload")}
          pending={save.isPending}
          onClose={() => setSheet(undefined)}
          onEdit={
            access.canEdit
              ? (editing) => setSheet({ ...sheet, editing })
              : undefined
          }
          onDelete={
            access.canDelete && selected
              ? () => setDeleting(selected)
              : undefined
          }
          onSave={(values) =>
            save.mutate(
              { id: sheet.id, values },
              {
                onSuccess: () => {
                  setSheet(undefined);
                  toast.add({ type: "success", title: t("saved") });
                },
                onError: () => toast.add({ type: "error", title: t("failed") }),
              },
            )
          }
        />
      )}
      {deleting && access.canDelete && (
        <ConfirmDialog
          portalContainer={container}
          title={t("delete")}
          description={t("deleteDescription", { name: deleting[primary] })}
          cancelLabel={dashboard("cancelEdit")}
          confirmLabel={t("delete")}
          confirmVariant="destructive"
          pending={remove.isPending}
          onCancel={() => setDeleting(undefined)}
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                setDeleting(undefined);
                setSheet(undefined);
                toast.add({ type: "success", title: t("deleted") });
              },
              onError: (error) => {
                setDeleting(undefined);
                toast.add({
                  type: "error",
                  title: t(
                    getApiErrorCode(error) === "DESTINATION_IN_USE"
                      ? "inUse"
                      : "failed",
                  ),
                });
              },
            })
          }
        />
      )}
    </section>
  );
}
