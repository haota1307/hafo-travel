"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { Download, ListFilter, Plus } from "lucide-react";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import {
  DataTableDateRangeFilter,
  type DateRangeFilterValue,
} from "@/components/shared/data-table/date-range-filter";
import { DataTableFacetedFilter } from "@/components/shared/data-table/faceted-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { PageHeading } from "@/components/shared/page-heading";
import { PageError } from "@/components/shared/page-error";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { CancellationCases } from "@/features/departure-operations/components/cancellation-cases";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { downloadCsv } from "@/lib/download-csv";
import { formatDateTime, formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import { BookingCreator, type CreatorAccess } from "./booking-creator";
import { canReadBookingPayments } from "./booking-payments";
import { isBookingPaymentOverdue } from "../booking-payment-deadline";
import { useBookings, type BookingReader } from "../bookings.queries";
import {
  bookingFiltersSchema,
  bookingListSortSchema,
  type Booking,
  type BookingFilters,
} from "../bookings.schema";
import {
  BookingSheet,
  BookingStatusBadge,
  bookingActions,
} from "./booking-sheet";

const emptyRows: Booking[] = [];

const paymentTones = {
  not_required: "neutral",
  unpaid: "warning",
  partial: "info",
  paid: "success",
  overpaid: "error",
} as const;

function guestCount(booking: Booking) {
  return booking.adultCount + booking.childCount + booking.infantCount;
}

export function BookingsScreen({
  reader,
  actorName,
  permissions,
}: {
  reader: BookingReader;
  actorName?: string;
  permissions: string[];
}) {
  const t = useTranslations("dashboard.booking");

  const access = usePagePermissions("bookings", permissions);
  const accounts = usePagePermissions("users", permissions);
  const inquiries = usePagePermissions("inquiries", permissions);

  if (!access.canView) {
    return (
      <>
        <PageHeading title={t("title")} description={t("description")} />
        <PageError status={403} />
      </>
    );
  }

  return (
    <BookingList
      permissions={permissions}
      reader={reader}
      creatorAccess={{
        actorId: reader.actorId,
        actorName,
        canRead: permissions.includes("user.get_by_id"),
        canOpen: accounts.canView,
      }}
      canReadInquiry={inquiries.canView}
      canReadCustomers={permissions.includes("customer.get_all")}
      canCreate={access.canCreate}
      canConfirm={access.can("booking.confirm")}
      canUpdate={access.can("booking.update")}
      canAdjustPrice={access.can("booking.adjust_price")}
      canCancel={access.can("booking.cancel")}
      canChangeDeparture={access.can("booking.change_departure")}
    />
  );
}

function BookingList({
  permissions,
  reader,
  canCreate,
  canConfirm,
  creatorAccess,
  canReadInquiry,
  canReadCustomers,
  canUpdate,
  canAdjustPrice,
  canCancel,
  canChangeDeparture,
}: {
  permissions: string[];
  reader: BookingReader;
  canCreate: boolean;
  canConfirm: boolean;
  creatorAccess: CreatorAccess;
  canReadInquiry: boolean;
  canReadCustomers: boolean;
  canUpdate: boolean;
  canAdjustPrice: boolean;
  canCancel: boolean;
  canChangeDeparture: boolean;
}) {
  const t = useTranslations("dashboard.booking");
  const [cases, setCases] = useState(false);
  const operations = usePagePermissions("departure-operations", permissions);
  const caseLabels = useTranslations("dashboard.departureOperations.cases");
  const refundLabels = useTranslations("dashboard.refund");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("template");
  const locale = useLocale();
  const format = useFormatter();
  const { container } = useDashboardLayout();
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);
  const [columnSort] = sorting;
  const [creating, setCreating] = useState(false);
  const [source, setSource] = useState<Booking>();
  const params = useSearchParams();
  const canReadPayments = canReadBookingPayments(permissions);
  const filters: BookingFilters = {};

  for (const key of Object.keys(
    bookingFiltersSchema.shape,
  ) as (keyof typeof bookingFiltersSchema.shape)[]) {
    if (
      (key === "paymentStatus" || key === "refundStatus") &&
      !canReadPayments
    ) {
      continue;
    }

    const parsed = bookingFiltersSchema.shape[key].safeParse(
      params.get(key) ?? undefined,
    );

    if (parsed.success && parsed.data) {
      Object.assign(filters, { [key]: parsed.data });
    }
  }

  const recordId = z.uuid().safeParse(params.get("record")).data;
  const now = useNow({ updateInterval: 60000 });
  const editPermissions = {
    canUpdate,
    canConfirm,
    canCancel,
    canAdjustPrice,
    canChangeDeparture,
  };

  function updateParams(changes: Record<string, string | undefined>) {
    const url = new URL(window.location.href);

    for (const [key, value] of Object.entries(changes)) {
      if (value) {
        url.searchParams.set(key, value);
      } else {
        url.searchParams.delete(key);
      }
    }

    window.history.replaceState(null, "", url);
  }

  function openRecord(id?: string, mode?: string) {
    updateParams({
      record: id,
      mode: id && mode !== "view" ? mode : undefined,
    });
  }

  const sort = columnSort
    ? bookingListSortSchema.parse({
        sortBy: columnSort.id,
        sortOrder: columnSort.desc ? "desc" : "asc",
      })
    : undefined;
  const searching = search.trim() !== debouncedSearch;
  const list = useBookings(
    reader,
    locale,
    pagination.pageIndex + 1,
    pagination.pageSize,
    debouncedSearch,
    !searching,
    { ...filters, ...sort },
  );
  const loading = searching || list.isPending;
  const rows = searching ? emptyRows : (list.data?.items ?? emptyRows);
  const { selected, rowSelection } = usePagedRowSelection(
    rows,
    (row) => row.id,
    JSON.stringify([
      reader.actorId,
      reader.roleId,
      locale,
      search.trim(),
      filters,
    ]),
  );
  const labels: Record<string, string> = {
    code: dashboard("primary.bookings"),
    name: t("name"),
    tourTitle: t("tour"),
    departureDate: t("date"),
    guests: t("guests"),
    totalVnd: t("total"),
    status: t("status"),
    paymentStatus: t("paymentStatus"),
    customerRequest: t("requests.title"),
    createdAt: t("createdAt"),
    holdExpiresAt: t("hold"),
    createdBy: t("createdBy"),
  };

  const header: ColumnDef<Booking>["header"] = ({ column }) => (
    <DataTableColumnHeader
      column={column}
      container={container}
      title={labels[column.id]}
    />
  );

  const paymentColumn: ColumnDef<Booking> = {
    accessorKey: "paymentStatus",
    header,
    cell: ({ row: { original } }) => {
      if (
        !original.paymentStatus ||
        original.paidVnd === undefined ||
        original.remainingVnd === undefined
      ) {
        return null;
      }

      const paid = format.number(original.paidVnd, vndFormatOptions);
      const due = format.number(original.remainingVnd, vndFormatOptions);
      const balance = `${t("paidVnd")} ${paid} · ${t("remainingVnd")} ${due}`;
      const refundStatus = original.refundStatus;

      return (
        <div className="grid justify-items-start gap-1">
          <LabeledTooltip label={balance} portalContainer={container}>
            <span tabIndex={0} aria-description={balance}>
              <StatusBadge tone={paymentTones[original.paymentStatus]}>
                {t(original.paymentStatus)}
              </StatusBadge>
            </span>
          </LabeledTooltip>
          {refundStatus && refundStatus !== "not_refunded" && (
            <StatusBadge
              tone={refundStatus === "fully_refunded" ? "success" : "info"}
            >
              {refundLabels(refundStatus)}
            </StatusBadge>
          )}
          {isBookingPaymentOverdue(original, now) && (
            <span className="text-xs font-medium text-destructive">
              {t("paymentOverdue")}
            </span>
          )}
        </div>
      );
    },
  };
  const columns: ColumnDef<Booking>[] = [
    createSelectionColumn<Booking>(
      common("selectAll"),
      (row) => common("selectRow") + " · " + row.code,
    ),
    {
      accessorKey: "code",
      enableHiding: false,
      header,
      cell: ({ row }) => (
        <button
          type="button"
          className="inline-flex max-w-80 items-baseline gap-2 text-start hover:text-table-action focus-visible:text-table-action"
          onClick={() => openRecord(row.original.id)}
        >
          <span className="shrink-0 font-medium">{row.original.code}</span>
          <span className="truncate text-muted-foreground">
            {row.original.departureCode}
          </span>
        </button>
      ),
    },
    { accessorKey: "name", header },
    { accessorKey: "tourTitle", header },
    {
      accessorKey: "departureDate",
      header,
      cell: ({ row }) => formatDateOnly(row.original.departureDate),
    },
    {
      id: "guests",
      header,
      accessorFn: guestCount,
      cell: ({ getValue }) => format.number(getValue<number>()),
    },
    {
      accessorKey: "totalVnd",
      header,
      cell: ({ row }) => format.number(row.original.totalVnd, vndFormatOptions),
    },
    {
      accessorKey: "status",
      header,
      cell: ({ row }) => (
        <BookingStatusBadge
          status={row.original.status}
          holdExpiresAt={row.original.holdExpiresAt}
        />
      ),
    },
    ...(canReadPayments
      ? [paymentColumn, { accessorKey: "refundStatus", enableHiding: false }]
      : []),
    {
      id: "customerRequest",
      accessorFn: (booking) => booking.customerRequest?.status,
      header,
      enableSorting: false,
      cell: ({ row }) =>
        row.original.customerRequest?.status === "pending" && (
          <StatusBadge tone="warning">{t("requests.pending")}</StatusBadge>
        ),
    },
    {
      accessorKey: "createdAt",
      header,
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      accessorKey: "holdExpiresAt",
      header,
      cell: ({ row }) => formatDateTime(row.original.holdExpiresAt),
    },
    {
      accessorKey: "createdBy",
      header,
      cell: ({ row }) => (
        <BookingCreator
          userId={row.original.createdBy}
          access={creatorAccess}
        />
      ),
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row: { original } }) => (
        <DataTableRowActionsMenu
          actions={[
            { id: "view", label: dashboard("detail") },
            ...bookingActions(original, editPermissions, now).map(
              ({ id, label }) => ({ id, label: t(label) }),
            ),
            ...(canCreate && original.status === "cancelled"
              ? [{ id: "rebook" as const, label: t("rebook") }]
              : []),
          ]}
          container={container}
          label={dashboard("viewRecord", { name: original.code })}
          onAction={(action) => {
            if (action === "rebook") {
              setSource(original);
              openRecord();
              setCreating(true);

              return;
            }

            openRecord(original.id, action);
          }}
        />
      ),
    },
  ];
  const createdRange =
    filters.createdFrom || filters.createdTo
      ? { from: filters.createdFrom ?? "", to: filters.createdTo ?? "" }
      : undefined;
  const departureRange =
    filters.departureFrom || filters.departureTo
      ? { from: filters.departureFrom ?? "", to: filters.departureTo ?? "" }
      : undefined;
  const columnFilters: ColumnFiltersState = [];

  if (filters.tourId) {
    columnFilters.push({ id: "tourTitle", value: [filters.tourId] });
  }
  if (filters.status) {
    columnFilters.push({ id: "status", value: [filters.status] });
  }
  if (filters.paymentStatus) {
    columnFilters.push({ id: "paymentStatus", value: [filters.paymentStatus] });
  }
  if (filters.refundStatus) {
    columnFilters.push({ id: "refundStatus", value: [filters.refundStatus] });
  }
  if (filters.customerRequest) {
    columnFilters.push({
      id: "customerRequest",
      value: [filters.customerRequest],
    });
  }
  if (createdRange) {
    columnFilters.push({ id: "createdAt", value: createdRange });
  }
  if (departureRange) {
    columnFilters.push({ id: "departureDate", value: departureRange });
  }

  const departures = list.data?.filterDepartures ?? [];
  const tours = Array.from(
    new Map(
      departures.map((trip) => [
        trip.tourId,
        { value: trip.tourId, label: trip.tourTitle },
      ]),
    ).values(),
  );
  const additionalFilters = [
    {
      columnId: "tourTitle",
      title: t("tour"),
      options: tours,
    },
    ...(canReadPayments
      ? [
          {
            columnId: "paymentStatus",
            title: t("paymentStatus"),
            options: bookingFiltersSchema.shape.paymentStatus
              .unwrap()
              .options.map((value) => ({ value, label: t(value) })),
          },
          {
            columnId: "refundStatus",
            title: refundLabels("refundStatus"),
            options: bookingFiltersSchema.shape.refundStatus
              .unwrap()
              .options.map((value) => ({ value, label: refundLabels(value) })),
          },
        ]
      : []),
  ];
  const additionalFilterCount =
    additionalFilters.filter(({ columnId }) =>
      columnFilters.some(({ id }) => id === columnId),
    ).length + Number(Boolean(createdRange));
  const table = useDataTable({
    columns,
    data: rows,
    rowSelection,
    getRowId: (item) => item.id,
    manualPagination: true,
    manualFiltering: true,
    manualSorting: true,
    rowCount: searching ? undefined : list.data?.total,
    initialColumnVisibility: {
      refundStatus: false,
      createdAt: false,
      holdExpiresAt: false,
      createdBy: false,
    },
    columnFilters: {
      state: columnFilters,
      onChange: (update) => {
        const next =
          typeof update === "function" ? update(columnFilters) : update;
        const tour = next.find(({ id }) => id === "tourTitle")?.value as
          string[] | undefined;
        const status = next.find(({ id }) => id === "status")?.value as
          string[] | undefined;
        const paymentStatus = next.find(({ id }) => id === "paymentStatus")
          ?.value as string[] | undefined;
        const refundStatus = next.find(({ id }) => id === "refundStatus")
          ?.value as string[] | undefined;
        const customerRequest = next.find(({ id }) => id === "customerRequest")
          ?.value as string[] | undefined;
        const created = next.find(({ id }) => id === "createdAt")?.value as
          DateRangeFilterValue | undefined;
        const departure = next.find(({ id }) => id === "departureDate")
          ?.value as DateRangeFilterValue | undefined;

        updateParams({
          tourId: tour?.[0],
          status: status?.[0],
          paymentStatus: paymentStatus?.[0],
          refundStatus: refundStatus?.[0],
          customerRequest: customerRequest?.[0],
          departureId: undefined,
          createdFrom: created?.from,
          createdTo: created?.to,
          departureFrom: departure?.from,
          departureTo: departure?.to,
        });
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
    sorting: {
      state: sorting,
      onChange: (update) => {
        setSorting(update);
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
    globalFilter: { state: search, onChange: setSearch },
    pagination: { state: pagination, onChange: setPagination },
  });

  function exportSelected() {
    const fields = [
      {
        id: "code",
        get: (row: Booking) => `${row.code} · ${row.departureCode}`,
      },
      { id: "name", get: (row: Booking) => row.name },
      { id: "tourTitle", get: (row: Booking) => row.tourTitle },
      {
        id: "departureDate",
        get: (row: Booking) => formatDateOnly(row.departureDate),
      },
      { id: "guests", get: (row: Booking) => String(guestCount(row)) },
      { id: "totalVnd", get: (row: Booking) => String(row.totalVnd) },
      { id: "status", get: (row: Booking) => t(row.status) },
      ...(canReadPayments
        ? [
            {
              id: "paymentStatus",
              get: (row: Booking) =>
                row.paymentStatus ? t(row.paymentStatus) : "",
            },
          ]
        : []),
      { id: "createdAt", get: (row: Booking) => formatDateTime(row.createdAt) },
      {
        id: "holdExpiresAt",
        get: (row: Booking) => formatDateTime(row.holdExpiresAt),
      },
      { id: "createdBy", get: (row: Booking) => row.createdBy },
    ].filter(({ id }) => table.getColumn(id)?.getIsVisible());

    downloadCsv("bookings", [
      ["ID", ...fields.map(({ id }) => labels[id])],
      ...selected.map((row) => [row.id, ...fields.map(({ get }) => get(row))]),
    ]);
    table.resetRowSelection();
  }

  function close() {
    setCreating(false);
    setSource(undefined);
    openRecord();
  }

  return (
    <>
      <PageHeading
        title={t("title")}
        description={t("description")}
        action={
          canCreate && (
            <Button
              onClick={() => {
                setSource(undefined);
                setCreating(true);
              }}
            >
              <Plus />
              {t("add")}
            </Button>
          )
        }
      />
      {operations.canViewDetails && (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={!cases ? "default" : "outline"}
            onClick={() => setCases(false)}
          >
            {t("title")}
          </Button>
          <Button
            size="sm"
            variant={cases ? "default" : "outline"}
            onClick={() => setCases(true)}
          >
            {caseLabels("title")}
          </Button>
        </div>
      )}
      {operations.canViewDetails && cases ? (
        <CancellationCases
          reader={reader}
          canEdit={operations.can("departure_operation.update")}
          openBooking={openRecord}
        />
      ) : list.isError && !searching ? (
        <PageError
          status={
            list.error instanceof HttpError ? list.error.status : undefined
          }
          onRetry={() => list.refetch()}
          retrying={list.isFetching}
        />
      ) : (
        <div className="grid gap-4" aria-busy={loading || list.isFetching}>
          <DataTableToolbar
            table={table}
            container={container}
            label={(id) => labels[id] ?? id}
            filters={[
              {
                columnId: "status",
                title: t("status"),
                maxSelections: 1,
                options: bookingFiltersSchema.shape.status
                  .unwrap()
                  .options.map((value) => ({ value, label: t(value) })),
              },
              {
                columnId: "customerRequest",
                title: t("requests.count", {
                  count: list.data?.pendingCustomerRequestCount ?? 0,
                }),
                maxSelections: 1,
                options: [{ value: "pending", label: t("requests.pending") }],
              },
            ]}
            searchPlaceholder={t("search")}
            searchMaxLength={100}
          >
            <DataTableDateRangeFilter
              title={t("date")}
              container={container}
              value={departureRange}
              onChange={(value) =>
                table.getColumn("departureDate")?.setFilterValue(value)
              }
            />
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 rounded-md border-dashed px-2.5 text-sm shadow-xs"
                    aria-label={
                      additionalFilterCount > 0
                        ? t("moreFiltersActive", {
                            count: additionalFilterCount,
                          })
                        : undefined
                    }
                  />
                }
              >
                <ListFilter />
                {t("moreFilters")}
                {additionalFilterCount > 0 && (
                  <Badge variant="secondary" className="rounded-sm px-1">
                    {additionalFilterCount}
                  </Badge>
                )}
              </PopoverTrigger>
              {container && (
                <PopoverContent
                  portalContainer={container}
                  align="end"
                  className="w-80 max-w-[calc(100vw-2rem)]"
                >
                  <PopoverTitle className="sr-only">
                    {t("moreFilters")}
                  </PopoverTitle>
                  <div className="flex flex-wrap gap-2">
                    {additionalFilters.map(({ columnId, title, options }) => (
                      <DataTableFacetedFilter
                        key={columnId}
                        container={container}
                        column={table.getColumn(columnId)}
                        title={title}
                        options={options}
                        maxSelections={1}
                      />
                    ))}
                    <DataTableDateRangeFilter
                      title={t("bookingDate")}
                      container={container}
                      value={createdRange}
                      onChange={(value) =>
                        table.getColumn("createdAt")?.setFilterValue(value)
                      }
                    />
                  </div>
                </PopoverContent>
              )}
            </Popover>
          </DataTableToolbar>
          <DataTableGrid
            table={table}
            empty={loading ? <p role="status">{t("loading")}</p> : t("empty")}
          />
          <DataTablePagination
            table={table}
            container={container}
            disabled={loading}
          />
          <DataTableBulkActions
            container={container}
            count={selected.length}
            entity={dashboard("bulkEntity", {
              section: "bookings",
              count: selected.length,
            })}
            onClear={() => table.resetRowSelection()}
          >
            <LabeledTooltip
              label={dashboard("exportSelected")}
              portalContainer={container}
            >
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                aria-label={dashboard("exportSelected")}
                onClick={exportSelected}
              >
                <Download />
              </Button>
            </LabeledTooltip>
          </DataTableBulkActions>
        </div>
      )}
      {(creating || recordId) && (
        <BookingSheet
          permissions={permissions}
          key={recordId ?? "create"}
          id={recordId}
          creatorAccess={creatorAccess}
          canReadInquiry={canReadInquiry}
          canReadCustomers={canReadCustomers}
          reader={reader}
          {...editPermissions}
          mode={params.get("mode")}
          initialValues={
            source
              ? {
                  inquiryId: source.inquiryId,
                  customerUserId: source.customerUserId,
                  name: source.name,
                  email: source.email ?? "",
                  phoneNumber: source.phoneNumber ?? "",
                  departureId: source.departureId,
                  adultCount: source.adultCount,
                  childCount: source.childCount,
                  infantCount: source.infantCount,
                  note: source.note ?? "",
                }
              : undefined
          }
          locale={locale}
          onClose={close}
          onCreated={(booking) => {
            setCreating(false);
            setSource(undefined);
            openRecord(booking.id);
          }}
        />
      )}
    </>
  );
}
