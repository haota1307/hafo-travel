"use client";

import type { ColumnFiltersState } from "@tanstack/react-table";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  DataTableDateRangeFilter,
  type DateRangeFilterValue,
} from "@/components/shared/data-table/date-range-filter";
import { DataTableFacetedFilter } from "@/components/shared/data-table/faceted-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { FilterToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { DataTableViewOptions } from "@/components/shared/data-table/view-options";
import { PageHeading } from "@/components/shared/page-heading";
import { usePortalContainer } from "@/components/shared/portal-container";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format-date-time";
import { notificationContent } from "../notifications-ui";
import { useNotifications } from "../notifications.queries";
import type { NotificationItem } from "../notifications.schema";
import {
  NotificationDetails,
  NotificationIcon,
  NotificationList,
  NotificationListState,
  useNotificationActions,
} from "./notification-list";
import { HistoryActions } from "./history-actions";

const types = [
  "DEPARTURE_CANCELLED",
  "CANCELLATION_CASE_OPENED",
  "CANCELLATION_CASE_ASSIGNED",
  "CANCELLATION_CHANGE_REQUESTED",
  "CANCELLATION_REFUND_REQUESTED",
  "DEPARTURE_ASSIGNED",
  "DEPARTURE_TASK_ASSIGNED",
  "DEPARTURE_TASK_UPCOMING",
  "DEPARTURE_TASK_DUE",
  "DEPARTURE_TASK_OVERDUE",
  "DEPARTURE_ITINERARY_CHANGED",
  "DEPARTURE_REMINDER",
  "DEPARTURE_MEETING_CHANGED",
  "REFUND_REQUIRED",
  "PAYMENT_ADJUSTMENT_REQUIRED",
  "SAGA_INTERVENTION_REQUIRED",
  "REFUND_RECORDED",
  "REFUND_VOIDED",
  "TRANSACTION_RECONCILIATION_REQUIRED",
  "BOOKING_CREATED",
  "BOOKING_CANCELLATION_REQUESTED",
  "BOOKING_DEPARTURE_REQUESTED",
  "BOOKING_CANCELLED",
  "BOOKING_DEPARTURE_CHANGED",
  "BOOKING_CANCELLATION_REJECTED",
  "BOOKING_CANCELLATION_EXPIRED",
  "BOOKING_DEPARTURE_REJECTED",
  "BOOKING_DEPARTURE_EXPIRED",
  "BOOKING_HELD",
  "BOOKING_HOLD_EXPIRED",
  "PAYMENT_HOLD_REMINDER",
  "PAYMENT_DEPARTURE_REMINDER",
  "PAYMENT_BALANCE_REMINDER",
  "BOOKING_CONFIRMED",
  "TOUR_REVIEW_INVITATION",
  "BOOKING_PAID",
  "BOOKING_DEPOSIT",
  "BOOKING_PAID_CONFIRMED",
  "BOOKING_DEPOSIT_CONFIRMED",
  "INQUIRY_CREATED",
  "INQUIRY_ASSIGNED",
  "CUSTOMER_SUPPORT_ASSIGNED",
  "INQUIRY_FOLLOW_UP",
  "PASSWORD_CHANGED",
  "GOOGLE_LINKED",
] satisfies NotificationItem["type"][];

export function NotificationsScreen({
  userId,
  dashboard = false,
}: {
  userId: string;
  dashboard?: boolean;
}) {
  const t = useTranslations("notifications");
  const locale = useLocale();
  const common = useTranslations("dashboardCommon");
  const container = usePortalContainer();
  const [filters, setFilters] = useState<ColumnFiltersState>([]);
  const [range, setRange] = useState<DateRangeFilterValue>();
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 });
  const filtered = filters.length > 0 || !!range;
  const { openNotification, renderActions, isPending } =
    useNotificationActions(userId);

  function columnLabel(id: string) {
    switch (id) {
      case "data":
        return t("content");
      case "occurredAt":
        return t("date");
      case "readAt":
        return t("status");
      default:
        return t("title");
    }
  }

  function selection(id: string) {
    const value = filters.find((filter) => filter.id === id)?.value;

    return Array.isArray(value) && typeof value[0] === "string"
      ? value[0]
      : undefined;
  }

  const status = selection("readAt");
  const notifications = useNotifications(userId, {
    page: pagination.pageIndex + 1,
    limit: pagination.pageSize,
    status: status === "read" || status === "unread" ? status : undefined,
    type: selection("type"),
    from: range?.from || undefined,
    to: range?.to || undefined,
  });
  const table = useDataTable<NotificationItem>({
    columns: [
      {
        accessorKey: "type",
        header: columnLabel("type"),
        enableHiding: false,
        cell: ({ row: { original: item } }) => (
          <button
            type="button"
            className="flex min-w-56 items-center gap-2 rounded-md text-start whitespace-normal hover:text-table-action focus-visible:text-table-action focus-visible:ring-2 focus-visible:ring-ring"
            disabled={isPending}
            onClick={() => openNotification(item)}
          >
            <NotificationIcon item={item} showUnread={false} />
            <span className={item.readAt ? "font-medium" : "font-semibold"}>
              {notificationContent(item, t, locale).title}
            </span>
          </button>
        ),
      },
      {
        accessorKey: "data",
        header: columnLabel("data"),
        cell: ({ row }) => (
          <div className="grid min-w-56 gap-0.5 whitespace-normal">
            <NotificationDetails item={row.original} />
          </div>
        ),
      },
      {
        accessorKey: "occurredAt",
        header: columnLabel("occurredAt"),
        cell: ({ row }) => (
          <time dateTime={row.original.occurredAt}>
            {formatDateTime(row.original.occurredAt)}
          </time>
        ),
      },
      {
        accessorKey: "readAt",
        header: columnLabel("readAt"),
        cell: ({ row }) => (
          <StatusBadge tone={row.original.readAt ? "success" : "error"}>
            {t(row.original.readAt ? "read" : "unread")}
          </StatusBadge>
        ),
      },
      {
        id: "actions",
        enableHiding: false,
        cell: ({ row }) => renderActions(row.original),
      },
    ],
    getRowId: (item) => item.id,
    data: notifications.isSuccess ? notifications.data.items : [],
    rowCount: notifications.data?.total,
    manualFiltering: true,
    manualPagination: true,
    columnFilters: { state: filters, onChange: setFilters },
    pagination: { state: pagination, onChange: setPagination },
  });

  function updateRange(value?: DateRangeFilterValue) {
    setRange(value);
    table.setPageIndex(0);
  }

  return (
    <>
      <PageHeading
        title={t("title")}
        description={t("description")}
        action={<HistoryActions userId={userId} dashboard={dashboard} />}
      />
      <div
        className="@container/content space-y-4"
        aria-busy={notifications.isFetching}
      >
        <FilterToolbar>
          <DataTableFacetedFilter
            container={container}
            column={table.getColumn("readAt")}
            title={t("status")}
            options={[
              { label: t("read"), value: "read" },
              { label: t("unread"), value: "unread" },
            ]}
            maxSelections={1}
          />
          <DataTableFacetedFilter
            container={container}
            column={table.getColumn("type")}
            title={t("type")}
            options={types.map((value) => ({
              value,
              label: t(`types.${value}`),
            }))}
            maxSelections={1}
          />
          <DataTableDateRangeFilter
            container={container}
            title={t("date")}
            value={range}
            onChange={updateRange}
          />
          {filtered && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setFilters([]);
                updateRange();
              }}
            >
              {common("reset")}
            </Button>
          )}
          {dashboard && (
            <DataTableViewOptions
              table={table}
              label={columnLabel}
              container={container}
            />
          )}
        </FilterToolbar>
        {dashboard ? (
          <DataTableGrid
            table={table}
            empty={
              <NotificationListState
                notifications={notifications}
                filtered={filtered}
              />
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card text-card-foreground">
            <NotificationList
              userId={userId}
              notifications={notifications}
              filtered={filtered}
            />
          </div>
        )}
        {(dashboard || !!notifications.data?.total) && (
          <DataTablePagination
            container={container}
            table={table}
            disabled={notifications.isFetching}
          />
        )}
      </div>
    </>
  );
}
