"use client";

import { useState } from "react";
import type { ColumnFiltersState } from "@tanstack/react-table";
import { Ellipsis, Pencil, Plus, Repeat2, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { passengerGroups } from "@/features/bookings/bookings.schema";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { normalizeSearch } from "@/features/dashboard/sections";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";

import type {
  DepartureManifestGroup,
  DeparturePassengerAction,
} from "../departure-manifest.schema";
import { useDepartureManifest } from "../departure-operations.queries";
import { DeparturePassengerDialog } from "./departure-passenger-dialog";

type ManifestRow = DepartureManifestGroup["rows"][number] & {
  booking: DepartureManifestGroup;
};

type DepartureManifestProps = {
  reader: DepartureReader;
  id: string;
  locale: string;
  departureDate: string;
  canUpdate: boolean;
};

const columns: ColumnDef<ManifestRow>[] = [
  {
    accessorKey: "ageGroup",
    enableHiding: false,
    filterFn: (row, column, values: string[]) =>
      values.includes(row.getValue(column)),
  },
  {
    id: "information",
    accessorFn: (row) => (row.name ? "complete" : "missing"),
    enableHiding: false,
    filterFn: (row, column, values: string[]) =>
      values.includes(row.getValue(column)),
  },
];

export function DepartureManifest(props: DepartureManifestProps) {
  const { reader, id, locale } = props;
  const t = useTranslations("dashboard.departureOperations");
  const query = useDepartureManifest(reader, id, locale);

  if (query.isError) {
    return (
      <PageError
        status={
          query.error instanceof HttpError ? query.error.status : undefined
        }
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }

  if (query.isPending) {
    return <p role="status">{t("manifest.loading")}</p>;
  }

  return <DepartureManifestTable {...props} groups={query.data} />;
}

function DepartureManifestTable({
  groups,
  reader,
  id,
  locale,
  departureDate,
  canUpdate,
}: DepartureManifestProps & { groups: DepartureManifestGroup[] }) {
  const t = useTranslations("dashboard.departureOperations.manifest");
  const booking = useTranslations("dashboard.booking");
  const format = useFormatter();
  const { container } = useDashboardLayout();
  const [filters, setFilters] = useState<ColumnFiltersState>([]);
  const [selection, setSelection] = useState<{
    row: ManifestRow;
    action: DeparturePassengerAction;
  }>();
  const table = useDataTable({
    columns,
    data: groups.flatMap((group) =>
      group.rows.map((row) => ({ ...row, booking: group })),
    ),
    getRowId: ({ key }) => key,
    globalFilterFn: ({ original }, _column, search: string) => {
      const value = normalizeSearch(search);

      return (
        normalizeSearch(original.name ?? "").includes(value) ||
        normalizeSearch(original.booking.bookingCode).includes(value)
      );
    },
    manualPagination: true,
    columnFilters: { state: filters, onChange: setFilters },
  });
  const visibleGroups = new Map<DepartureManifestGroup, ManifestRow[]>();

  for (const { original } of table.getRowModel().rows) {
    const rows = visibleGroups.get(original.booking);

    if (rows) {
      rows.push(original);
    } else {
      visibleGroups.set(original.booking, [original]);
    }
  }

  return (
    <div className="space-y-3">
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) =>
          id === "ageGroup" ? booking("ageGroup") : t("information")
        }
        searchPlaceholder={t("search")}
        searchMaxLength={200}
        fullWidthSearchOnMobile
        showViewOptions={false}
        filters={[
          {
            columnId: "ageGroup",
            title: booking("ageGroup"),
            options: passengerGroups.map((value) => ({
              value,
              label: booking(value),
            })),
          },
          {
            columnId: "information",
            title: t("information"),
            options: [
              { value: "complete", label: t("complete") },
              { value: "missing", label: t("missing") },
            ],
            maxSelections: 1,
          },
        ]}
      />
      <div className="overflow-hidden rounded-md border">
        <Table className="min-w-3xl">
          <TableHeader>
            <TableRow>
              <TableHead>{booking("passengerName")}</TableHead>
              <TableHead>{booking("ageGroup")}</TableHead>
              <TableHead>{booking("dateOfBirth")}</TableHead>
              <TableHead>{booking("gender")}</TableHead>
              <TableHead>{booking("phoneNumber")}</TableHead>
              <TableHead>{booking("passengerNote")}</TableHead>
              {canUpdate && (
                <TableHead>
                  <span className="sr-only">{t("actions")}</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          {Array.from(visibleGroups, ([group, rows]) => (
            <TableBody
              key={group.bookingId}
              className="border-b last:border-b-0"
            >
              <TableRow className="bg-muted/50">
                <TableHead
                  scope="rowgroup"
                  colSpan={canUpdate ? 7 : 6}
                  className="whitespace-normal"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
                    <span className="font-semibold">{group.bookingCode}</span>
                    <span className="text-muted-foreground">
                      {[
                        group.contactName,
                        group.contactPhone,
                        group.contactEmail,
                      ]
                        .filter(Boolean)
                        .join(" ? ")}
                    </span>
                    {group.remainingVnd > 0 && (
                      <span className="text-amber-700 dark:text-amber-300">
                        {t("balance", {
                          amount: format.number(group.remainingVnd, {
                            style: "currency",
                            currency: "VND",
                          }),
                        })}
                      </span>
                    )}
                    {group.pendingRequest && (
                      <span className="text-amber-700 dark:text-amber-300">
                        {t(`pendingRequests.${group.pendingRequest.type}`)}
                      </span>
                    )}
                  </div>
                </TableHead>
              </TableRow>
              {rows.map((row) => (
                <TableRow key={row.key}>
                  <TableCell
                    className={
                      row.name ? "font-medium" : "text-muted-foreground"
                    }
                  >
                    {row.name ?? t("unfilled")}
                  </TableCell>
                  <TableCell>{booking(row.ageGroup)}</TableCell>
                  <TableCell>
                    {row.dateOfBirth ? formatDateOnly(row.dateOfBirth) : "–"}
                  </TableCell>
                  <TableCell>
                    {row.gender ? booking(row.gender) : "–"}
                  </TableCell>
                  <TableCell>{row.phoneNumber || "–"}</TableCell>
                  <TableCell className="min-w-32 max-w-96 whitespace-pre-wrap wrap-anywhere">
                    {row.note || "–"}
                  </TableCell>
                  {canUpdate && (
                    <TableCell className="text-end">
                      {row.passengerId ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            aria-label={t("passengerActions", {
                              name: row.name ?? "",
                            })}
                            render={<Button variant="ghost" size="icon-sm" />}
                          >
                            <Ellipsis />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            portalContainer={container}
                          >
                            <DropdownMenuItem
                              onClick={() =>
                                setSelection({ row, action: "edit" })
                              }
                            >
                              <Pencil />
                              {t("actionsByType.edit")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                setSelection({ row, action: "replace" })
                              }
                            >
                              <Repeat2 />
                              {t("actionsByType.replace")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() =>
                                setSelection({ row, action: "remove" })
                              }
                            >
                              <Trash2 />
                              {t("actionsByType.remove")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelection({ row, action: "add" })}
                        >
                          <Plus />
                          {t("actionsByType.add")}
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          ))}
          {visibleGroups.size === 0 && (
            <TableBody>
              <TableRow>
                <TableCell
                  colSpan={canUpdate ? 7 : 6}
                  className="h-24 text-center"
                >
                  {t(groups.length ? "noMatches" : "empty")}
                </TableCell>
              </TableRow>
            </TableBody>
          )}
        </Table>
      </div>
      {canUpdate && selection && (
        <DeparturePassengerDialog
          reader={reader}
          departureId={id}
          departureDate={departureDate}
          locale={locale}
          group={selection.row.booking}
          row={selection.row}
          action={selection.action}
          onClose={() => setSelection(undefined)}
        />
      )}
    </div>
  );
}
