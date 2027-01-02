"use client";

import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import { dashboardPath } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslations, useFormatter } from "next-intl";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { useAccountNames } from "@/features/users/use-account-names";
import { vndFormatOptions } from "@/lib/utils";
import { useDepartureTasks } from "../departure-operations.queries";
import type { TaskInput } from "../departure-operations.schema";

export function ObligationSummary({
  reader,
  id,
  permissions = [],
  assign,
  drafts = [],
  collapsed = false,
}: {
  reader: DepartureReader;
  id: string;
  permissions?: string[];
  assign?: (task: TaskInput) => void;
  drafts?: Partial<TaskInput>[];
  collapsed?: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const format = useFormatter();
  const tasks = useDepartureTasks(reader, id);
  const bookings = usePagePermissions("bookings", permissions);
  const transactions = usePagePermissions("transactions", permissions);
  const obligations = tasks.data?.obligations ?? [];
  const receipts = (tasks.data?.cashReceipts ?? []).filter(
    (receipt) =>
      ![...(tasks.data?.items ?? []), ...drafts].some(
        (task) => task.transactionId === receipt.transactionId,
      ),
  );
  const holders = useAccountNames(
    reader.actorId,
    undefined,
    permissions,
    assign ? receipts.map((receipt) => receipt.holderId) : [],
  );

  if (!obligations.length && (!assign || !receipts.length)) {
    return null;
  }

  const debts = obligations.filter((item) => item.kind === "debt");
  const refunds = obligations.filter((item) => item.kind === "refund");
  const money = (value: number) => format.number(value, vndFormatOptions);

  return (
    <details open={!collapsed} className="group rounded-lg border text-sm">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2.5 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-1.5 font-medium">
          <ChevronRight className="size-4 group-open:rotate-90" aria-hidden />
          {t("financialSummary")}
        </span>
        {debts.length > 0 && (
          <span className="text-muted-foreground">
            {t("owed", { count: debts.length })}{" "}
            <strong className="font-medium text-foreground">
              {money(debts.reduce((sum, item) => sum + item.amountVnd, 0))}
            </strong>
          </span>
        )}
        {refunds.length > 0 && (
          <span className="text-muted-foreground">
            {t("refund")}{" "}
            <strong className="font-medium text-foreground">
              {money(refunds.reduce((sum, item) => sum + item.amountVnd, 0))}
            </strong>
          </span>
        )}
      </summary>
      <ul className="divide-y border-t">
        {assign &&
          receipts.map(
            ({
              transactionId,
              bookingCode,
              bookingId,
              holderId,
              amountVnd,
            }) => (
              <li
                key={transactionId}
                className="flex flex-wrap items-center gap-2 px-3 py-2"
              >
                <DashboardRecordLink
                  href={
                    bookings.canView
                      ? dashboardPath("bookings", bookingId)
                      : undefined
                  }
                >
                  {bookingCode}
                </DashboardRecordLink>
                <span className="text-muted-foreground">
                  {t("cashReceiptLabel")}
                </span>
                <span className="tabular-nums">{money(amountVnd)}</span>
                <span className="text-muted-foreground">
                  {holders.label(holderId)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    assign({
                      kind: "remittance",
                      transactionId,
                      bookingId,
                      operatorId: holderId,
                      amountVnd,
                      party: holderId,
                      dueDate: "",
                      content: bookingCode + " · " + t("remittance"),
                    })
                  }
                >
                  {t("remittance")}
                </Button>
              </li>
            ),
          )}
        {obligations.map(
          ({ bookingId, bookingCode, kind, amountVnd, transactionId }) => {
            const assigned = [...(tasks.data?.items ?? []), ...drafts].some(
              (task) =>
                task.kind === kind &&
                task.bookingId === bookingId &&
                task.transactionId === transactionId,
            );

            return (
              <li
                className="flex flex-wrap items-center gap-2 px-3 py-2"
                key={[bookingId, kind, transactionId].join("-")}
              >
                <DashboardRecordLink
                  href={
                    bookings.canView
                      ? dashboardPath("bookings", bookingId)
                      : undefined
                  }
                >
                  {bookingCode}
                </DashboardRecordLink>
                <span className="text-muted-foreground">{t(kind)}</span>
                <span className="tabular-nums">{money(amountVnd)}</span>
                {transactionId && transactions.canView && (
                  <DashboardRecordLink
                    href={dashboardPath("transactions", transactionId)}
                  >
                    {t("transaction")}
                  </DashboardRecordLink>
                )}
                {assign && !assigned && (
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    onClick={() =>
                      assign({
                        kind,
                        transactionId,
                        bookingId,
                        amountVnd,
                        operatorId: "",
                        dueDate: "",
                        content: bookingCode + " · " + t(kind),
                      })
                    }
                  >
                    {t("assign")}
                  </Button>
                )}
              </li>
            );
          },
        )}
      </ul>
    </details>
  );
}
