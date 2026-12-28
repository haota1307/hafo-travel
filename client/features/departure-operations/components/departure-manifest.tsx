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
import { vndFormatOptions } from "@/lib/utils";

import type {
  DepartureManifestGroup,
  DeparturePassengerAction,
} from "../departure-manifest.schema";
import { useDepartureManifest } from "../departure-operations.queries";
import { PassengerProgress } from "./passenger-status";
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
  const rows = groups.flatMap((group) =>
    group.rows.map((row) => ({ ...row, booking: group })),
  );
  const table = useDataTable({
    columns,
    data: rows,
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
  const visibleRows = table.getRowModel().rows;
  const visibleGroups = new Map<DepartureManifestGroup, typeof visibleRows>();
  const columnCount = canUpdate ? 8 : 7;

  for (const row of visibleRows) {
    const passengers = visibleGroups.get(row.original.booking);

    if (passengers) {
      passengers.push(row);
    } else {
      visibleGroups.set(row.original.booking, [row]);
    }
  }

  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <dl className="flex flex-wrap gap-x-5 gap-y-1 tabular-nums">
          <div className="flex items-baseline gap-1.5 border-e pe-5">
            <dt>{booking("passengerTotal")}</dt>
            <dd className="font-semibold">
              <PassengerProgress
                complete={rows.filter(({ name }) => name).length}
                total={rows.length}
              />
            </dd>
          </div>
          {passengerGroups.map((group) => {
            const passengers = rows.filter(
              ({ ageGroup }) => ageGroup === group,
            );

            return (
              <div key={group} className="flex items-baseline gap-1.5">
                <dt className="text-muted-foreground">{booking(group)}</dt>
                <dd className="font-semibold">
                  <PassengerProgress
                    complete={passengers.filter(({ name }) => name).length}
                    total={passengers.length}
                  />
                </dd>
              </div>
            );
          })}
        </dl>
        <div className="min-w-0 max-sm:w-full">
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
        </div>
      </div>
      <div className="@container flex max-h-[60dvh] min-w-0 overflow-hidden rounded-lg border [&>[data-slot=table-container]]:overflow-auto">
        <Table className="min-w-3xl">
          <TableHeader className="sticky top-0 z-10 bg-popover">
            <TableRow>
              <TableHead scope="col" className="w-12 text-center">
                {booking("passengerIndex")}
              </TableHead>
              <TableHead scope="col" className="min-w-40">
                {booking("passengerName")}
              </TableHead>
              <TableHead scope="col">{booking("dateOfBirth")}</TableHead>
              <TableHead scope="col">{booking("ageGroup")}</TableHead>
              <TableHead scope="col">{booking("gender")}</TableHead>
              <TableHead scope="col">{booking("phoneNumber")}</TableHead>
              <TableHead scope="col">{booking("passengerNote")}</TableHead>
              {canUpdate && (
                <TableHead scope="col" className="w-12">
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
                  colSpan={columnCount}
                  className="whitespace-normal"
                >
                  <div className="sticky start-2 flex w-[calc(100cqw-1rem)] flex-wrap items-center gap-x-3 gap-y-1 py-2 wrap-anywhere">
                    <span className="font-semibold">{group.bookingCode}</span>
                    <span className="text-muted-foreground">
                      {[
                        group.contactName,
                        group.contactPhone,
                        group.contactEmail,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {group.remainingVnd > 0 && (
                      <span className="text-amber-700 max-sm:basis-full dark:text-amber-300">
                        {t("balance", {
                          amount: format.number(
                            group.remainingVnd,
                            vndFormatOptions,
                          ),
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
              {rows.map(({ original: row, index }) => (
                <TableRow key={row.key}>
                  <TableCell className="text-center text-muted-foreground tabular-nums">
                    {format.number(index + 1)}
                  </TableCell>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell>
                    {row.dateOfBirth && formatDateOnly(row.dateOfBirth)}
                  </TableCell>
                  <TableCell>{booking(row.ageGroup)}</TableCell>
                  <TableCell>{row.gender && booking(row.gender)}</TableCell>
                  <TableCell>{row.phoneNumber}</TableCell>
                  <TableCell className="min-w-32 max-w-96 whitespace-pre-wrap wrap-anywhere">
                    {row.note}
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
                  colSpan={columnCount}
                  className="h-20 text-center text-muted-foreground"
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
