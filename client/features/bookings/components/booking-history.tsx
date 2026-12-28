"use client";

import { useFormatter, useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { HttpError } from "@/lib/http";
import { formatDateOnly, formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";

import { useBookingHistory, type BookingReader } from "../bookings.queries";
import type { BookingHistoryEntry } from "../bookings.schema";
import { BookingCreator, type CreatorAccess } from "./booking-creator";

const fields: Record<string, string> = {
  code: "history.code",
  customerUserId: "customerAccount",
  inquiryId: "sourceInquiry",
  name: "name",
  email: "email",
  phoneNumber: "phoneNumber",
  tourTitle: "tour",
  departureCode: "departure",
  departureDate: "date",
  adultCount: "adultCount",
  childCount: "childCount",
  infantCount: "infantCount",
  adultPriceVnd: "history.adultPrice",
  childPriceVnd: "history.childPrice",
  infantPriceVnd: "history.infantPrice",
  totalVnd: "total",
  discountVnd: "discountVnd",
  surchargeVnd: "surchargeVnd",
  discountReason: "discountReason",
  surchargeReason: "surchargeReason",
  status: "status",
  holdExpiresAt: "hold",
  note: "note",
  passengers: "passengers",
  guestAgeRules: "history.ageRules",
  confirmedBy: "confirmedBy",
  confirmedAt: "confirmedAt",
  confirmationNote: "confirmationNote",
  cancellationReason: "cancellationReason",
  cancellationNote: "cancellationNote",
  cancelledBy: "history.cancelledBy",
  cancelledAt: "history.cancelledAt",
  reason: "history.reason",
};

function snapshot(value?: string): Record<string, unknown> {
  if (!value) {
    return {};
  }

  const parsed: unknown = JSON.parse(value);

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {};
  }

  return parsed as Record<string, unknown>;
}

type HistoryAccess = {
  creatorAccess?: CreatorAccess;
  customerUserId?: string;
};

export function BookingHistory({
  creatorAccess,
  customerUserId,
  id,
  reader,
  locale,
}: {
  id: string;
  reader: BookingReader;
  locale: string;
} & HistoryAccess) {
  const t = useTranslations("dashboard.booking");
  const history = useBookingHistory(reader, locale, id);

  if (history.isPending) {
    return <p role="status">{t("loading")}</p>;
  }

  if (history.isError) {
    return (
      <PageError
        status={
          history.error instanceof HttpError ? history.error.status : undefined
        }
        onRetry={() => history.refetch()}
        retrying={history.isFetching}
        className="min-h-56"
      />
    );
  }

  if (!history.data.length) {
    return (
      <p className="text-sm text-muted-foreground">{t("history.empty")}</p>
    );
  }

  return (
    <ol className="grid gap-4" aria-label={t("history.title")}>
      {history.data.map((entry) => (
        <BookingHistoryItem
          key={entry.id}
          entry={entry}
          creatorAccess={creatorAccess}
          customerUserId={customerUserId}
        />
      ))}
    </ol>
  );
}

function BookingHistoryItem({
  entry,
  creatorAccess,
  customerUserId,
}: { entry: BookingHistoryEntry } & HistoryAccess) {
  const t = useTranslations("dashboard.booking");
  const format = useFormatter();
  const before = snapshot(entry.beforeJson);
  const after = snapshot(entry.afterJson);

  function account(id: string, customer = false) {
    if (id === "system") {
      return t("history.system");
    }

    return creatorAccess ? (
      <BookingCreator
        access={creatorAccess}
        userId={id}
        customer={
          customer ||
          id === customerUserId ||
          id === after.customerUserId ||
          id === before.customerUserId
        }
      />
    ) : (
      "—"
    );
  }

  function fieldValue(key: string, data: unknown) {
    if (
      typeof data === "string" &&
      data &&
      ["customerUserId", "confirmedBy", "cancelledBy"].includes(key)
    ) {
      return account(data, key === "customerUserId");
    }

    return value(key, data);
  }

  function value(key: string, data: unknown): string {
    if (data === null || data === undefined || data === "") {
      return "—";
    }

    if (typeof data === "number") {
      return key.endsWith("Vnd")
        ? format.number(data, vndFormatOptions)
        : format.number(data);
    }

    if (key === "passengers" && Array.isArray(data)) {
      return (
        data
          .map((passenger, index) => {
            const details = Object.entries(passenger as Record<string, unknown>)
              .filter(
                ([field, item]) =>
                  fields[field] ||
                  (["ageGroup", "dateOfBirth", "gender"].includes(field) &&
                    item),
              )
              .map(
                ([field, item]) =>
                  `${t(fields[field] ?? field)}: ${value(field, item)}`,
              );

            return `${t("passengerNumber", { number: index + 1 })}: ${details.join(", ")}`;
          })
          .join("\n") || "—"
      );
    }

    if (key === "guestAgeRules" && typeof data === "object") {
      const rules = data as { childMinAge: number; adultMinAge: number };

      return t("history.ageRuleValues", rules);
    }

    if (typeof data === "string") {
      if (["status", "ageGroup", "gender"].includes(key) && t.has(data)) {
        return t(data);
      }

      if (
        key === "cancellationReason" &&
        t.has(`cancellationReasons.${data}`)
      ) {
        return t(`cancellationReasons.${data}`);
      }

      if (["holdExpiresAt", "confirmedAt", "cancelledAt"].includes(key)) {
        return formatDateTime(data);
      }

      if (["departureDate", "dateOfBirth"].includes(key)) {
        return formatDateOnly(data);
      }

      return data;
    }

    return "—";
  }

  const changes = Object.entries(fields).filter(
    ([key]) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );

  return (
    <li className="grid gap-3 rounded-lg border p-4">
      <div className="grid gap-1">
        <h3 className="font-semibold">
          {t.has(`history.actions.${entry.action}`)
            ? t(`history.actions.${entry.action}`)
            : t("history.changed")}
        </h3>
        <time
          dateTime={entry.createdAt}
          className="text-sm text-muted-foreground"
        >
          {formatDateTime(entry.createdAt)}
        </time>
        <p className="text-sm wrap-anywhere">{account(entry.actorUserId)}</p>
      </div>
      <dl className="grid gap-3">
        {changes.map(([key, label]) => (
          <div key={key} className="grid gap-1 border-t pt-2">
            <dt className="font-medium">{t(label)}</dt>
            <dd className="grid gap-2 text-sm sm:grid-cols-2">
              <div className="whitespace-pre-wrap wrap-anywhere">
                <span className="text-muted-foreground">
                  {t("history.before")}:{" "}
                </span>
                {fieldValue(key, before[key])}
              </div>
              <div className="whitespace-pre-wrap wrap-anywhere">
                <span className="text-muted-foreground">
                  {t("history.after")}:{" "}
                </span>
                {fieldValue(key, after[key])}
              </div>
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}
