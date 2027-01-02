"use client";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import {
  StatusBadge,
  type StatusBadgeTone,
} from "@/components/shared/status-badge";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useIsMobile } from "@/hooks/use-mobile";
import { downloadCsv } from "@/lib/download-csv";
import { formatDateTime, formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import { BookingCreator, type CreatorAccess } from "./booking-creator";
import { isBookingPaymentOverdue } from "../booking-payment-deadline";
import type { Booking } from "../bookings.schema";
import {
  BookingStatusBadge,
  bookingActions,
  bookingSections,
} from "./booking-sheet";
import type { Table } from "@/components/shared/data-table/table-features";

function guestCount(booking: Booking) {
  return booking.adultCount + booking.childCount + booking.infantCount;
}

export type BookingColumnOptions = {
  openRecord: (id: string, mode?: string) => void;
  canReadPayments: boolean;
  creatorAccess: CreatorAccess;
  canCreate: boolean;
  onCreate: (booking: Booking) => void;
  editPermissions: Parameters<typeof bookingActions>[1];
};

export function useBookingColumns({
  openRecord,
  canReadPayments,
  creatorAccess,
  canCreate,
  onCreate,
  editPermissions,
}: BookingColumnOptions) {
  const t = useTranslations("dashboard.booking");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("dashboardCommon");
  const format = useFormatter();
  const { container } = useDashboardLayout();
  const mobile = useIsMobile();
  const now = useNow({ updateInterval: 60000 });
  const labels: Record<string, string> = {
    code: dashboard("primary.bookings"),
    name: t("name"),
    tourTitle: t("tour"),
    departureDate: t("date"),
    guests: t("guests"),
    totalVnd: t("total"),
    status: t("status"),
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

  function summaryStatus(
    booking: Booking,
  ): { tone: StatusBadgeTone; key: string } | undefined {
    const { status, paymentStatus, refundStatus, remainingVnd } = booking;

    if (!canReadPayments || !paymentStatus || status === "pending") {
      return;
    }

    if (isBookingPaymentOverdue(booking, now)) {
      return { tone: "error", key: "confirmed.overdue" };
    }

    if (
      refundStatus === "fully_refunded" ||
      refundStatus === "partially_refunded"
    ) {
      return {
        tone: refundStatus === "fully_refunded" ? "neutral" : "info",
        key: `${status}.${refundStatus}`,
      };
    }

    if (status === "cancelled") {
      if (paymentStatus === "partial") {
        return { tone: "warning", key: "cancelled.partial" };
      }

      if (paymentStatus === "paid" || paymentStatus === "overpaid") {
        return { tone: "warning", key: "cancelled.paid" };
      }

      return;
    }

    if (paymentStatus === "overpaid") {
      return { tone: "error", key: "confirmed.overpaid" };
    }

    if ((remainingVnd ?? 0) > 0) {
      return { tone: "warning", key: "confirmed.due" };
    }

    if (paymentStatus === "paid") {
      return { tone: "success", key: "confirmed.paid" };
    }
  }

  function renderStatus(booking: Booking) {
    const summary = summaryStatus(booking);
    const badge = summary ? (
      <StatusBadge tone={summary.tone}>
        {t(`listStatus.${summary.key}.label`)}
      </StatusBadge>
    ) : (
      <BookingStatusBadge
        status={booking.status}
        holdExpiresAt={booking.holdExpiresAt}
      />
    );

    if (!canReadPayments) {
      return badge;
    }

    const description = [
      summary && t(`listStatus.${summary.key}.description`),
      booking.paidVnd !== undefined &&
        `${t("paidVnd")} ${format.number(booking.paidVnd, vndFormatOptions)}`,
      booking.refundedVnd !== undefined &&
        `${dashboard("payment.refundedVnd")} ${format.number(booking.refundedVnd, vndFormatOptions)}`,
      booking.remainingVnd !== undefined &&
        `${t("remainingVnd")} ${format.number(booking.remainingVnd, vndFormatOptions)}`,
    ]
      .filter(Boolean)
      .join(". ");

    if (!description) {
      return badge;
    }

    return (
      <LabeledTooltip label={description} portalContainer={container}>
        <span
          className="inline-block"
          tabIndex={0}
          aria-description={description}
        >
          {badge}
        </span>
      </LabeledTooltip>
    );
  }

  const columns: ColumnDef<Booking>[] = [
    createSelectionColumn<Booking>(
      common("selectAll"),
      (row) => common("selectRow") + " · " + row.code,
    ),
    {
      accessorKey: "code",
      enableHiding: false,
      header,
      cell: ({ row, table }) => (
        <div className="grid gap-1.5 max-md:w-[min(20rem,calc(100vw-8rem))]">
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
          {mobile && table.getColumn("name")?.getIsVisible() && (
            <span className="whitespace-normal wrap-anywhere">
              {row.original.name}
            </span>
          )}
          {mobile &&
            table.getColumn("status")?.getIsVisible() &&
            renderStatus(row.original)}
        </div>
      ),
    },
    {
      accessorKey: "name",
      header,
      meta: {
        className:
          "min-w-36 max-w-56 whitespace-normal wrap-anywhere max-md:hidden",
      },
    },
    {
      accessorKey: "tourTitle",
      header,
      meta: { className: "min-w-40 max-w-64 whitespace-normal wrap-anywhere" },
    },
    {
      accessorKey: "departureDate",
      enableSorting: true,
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
      enableSorting: true,
      header,
      cell: ({ row }) => format.number(row.original.totalVnd, vndFormatOptions),
    },
    {
      accessorKey: "status",
      header,
      meta: { className: "max-md:hidden" },
      cell: ({ row }) => (mobile ? null : renderStatus(row.original)),
    },
    ...(canReadPayments
      ? [
          { accessorKey: "paymentStatus", enableHiding: false },
          { accessorKey: "refundStatus", enableHiding: false },
        ]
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
      enableSorting: true,
      header,
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      accessorKey: "holdExpiresAt",
      enableSorting: true,
      header,
      cell: ({ row }) => formatDateTime(row.original.holdExpiresAt),
    },
    {
      accessorKey: "createdBy",
      header,
      cell: ({ row }) => (
        <BookingCreator
          fallback=""
          userId={row.original.createdBy}
          customer={row.original.createdBy === row.original.customerUserId}
          access={creatorAccess}
        />
      ),
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row: { original } }) => {
        const actions = bookingActions(original, editPermissions, now);
        const edit = actions.find(({ id }) => id === "edit");

        return (
          <DataTableRowActionsMenu
            actions={[
              { id: "view", label: dashboard("detail") },
              ...(edit ? [{ id: edit.id, label: t(edit.label) }] : []),
              ...bookingSections(original, canReadPayments).map(
                ({ id, label }) => ({
                  id,
                  label: t(label),
                  separatorBefore: id === "passenger-list",
                }),
              ),
              ...actions
                .filter(({ id }) => id !== "edit" && id !== "passengers")
                .map(({ id, label }) => ({
                  id,
                  label: t(label),
                  destructive: id === "cancel",
                })),
              ...(canCreate && original.status === "cancelled"
                ? [{ id: "rebook", label: t("rebook") }]
                : []),
            ]}
            container={container}
            label={t("actionsFor", { code: original.code })}
            onAction={(action) => {
              if (action === "rebook") {
                onCreate(original);

                return;
              }

              openRecord(original.id, action);
            }}
          />
        );
      },
    },
  ];

  function exportSelected(table: Table<Booking>, selected: Booking[]) {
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
      {
        id: "status",
        get: (row: Booking) => {
          const summary = summaryStatus(row);

          return summary ? t(`listStatus.${summary.key}.label`) : t(row.status);
        },
      },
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

  return { columns, labels, exportSelected };
}
