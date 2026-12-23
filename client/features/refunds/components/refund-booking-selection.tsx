"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  useBooking,
  useBookings,
  type BookingReader,
} from "@/features/bookings/bookings.queries";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { vndFormatOptions } from "@/lib/utils";
import type { Refund } from "../refunds.schema";
import { CreateRefund } from "./create-refund";

export function RefundBookingSelection({
  reader,
  onClose,
  onCreated,
}: {
  reader: BookingReader;
  onClose: () => void;
  onCreated: (refund: Refund) => void;
}) {
  const t = useTranslations("dashboard.refund");
  const payment = useTranslations("dashboard.payment");
  const common = useTranslations("template");
  const locale = useLocale();
  const format = useFormatter();
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [bookingId, setBookingId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const searching = search.trim() !== debouncedSearch;
  const list = useBookings(reader, locale, 1, 20, debouncedSearch, !searching);
  const detail = useBooking(reader, locale, bookingId);
  const booking = detail.data;
  const results = (searching ? [] : (list.data?.items ?? [])).map(
    ({ id, code, name }) => ({ value: id, label: `${code} · ${name}` }),
  );
  const options =
    booking && !results.some(({ value }) => value === booking.id)
      ? [
          { value: booking.id, label: `${booking.code} · ${booking.name}` },
          ...results,
        ]
      : results;
  const retained = booking?.retainedVnd;
  const refundable = booking?.refundableVnd;
  const canContinue =
    !detail.isError &&
    !detail.isFetching &&
    retained !== undefined &&
    refundable !== undefined &&
    refundable > 0;

  if (confirmed && booking && refundable !== undefined) {
    return (
      <CreateRefund
        reader={reader}
        booking={booking}
        onClose={onClose}
        onCreated={onCreated}
      />
    );
  }

  return (
    <DashboardSheet onClose={onClose}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetTitle className="text-xl font-semibold">{t("create")}</SheetTitle>
        <SheetDescription>{t("chooseBookingDescription")}</SheetDescription>
      </SheetHeader>
      <div className="grid gap-4 px-5 pb-6">
        <FormCombobox
          name="bookingId"
          label={payment("booking")}
          placeholder={payment("choose")}
          options={options}
          required
          selection={{
            value: bookingId,
            onChange: setBookingId,
            onBlur: () => {},
            invalid: false,
          }}
          remoteSearch={{
            placeholder: payment("searchBooking"),
            onChange: setSearch,
            results,
          }}
        />
        {list.isError && !searching && (
          <PageError
            onRetry={() => list.refetch()}
            retrying={list.isFetching}
          />
        )}
        {detail.isError ? (
          <PageError
            onRetry={() => detail.refetch()}
            retrying={detail.isFetching}
          />
        ) : bookingId && detail.isPending ? (
          <p role="status">{common("loading")}</p>
        ) : retained !== undefined && refundable !== undefined ? (
          <>
            <dl className="grid gap-2 rounded-lg border p-4">
              {(
                [
                  ["retainedVnd", retained],
                  ["refundableVnd", refundable],
                ] as const
              ).map(([key, amount]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2"
                >
                  <dt className="text-muted-foreground">{payment(key)}</dt>
                  <dd className="font-semibold tabular-nums">
                    {format.number(amount, vndFormatOptions)}
                  </dd>
                </div>
              ))}
            </dl>
            {refundable <= 0 && (
              <p role="status" className="text-muted-foreground">
                {t("noRefundAvailable")}
              </p>
            )}
          </>
        ) : null}
        <div className="flex justify-end">
          <Button
            type="button"
            disabled={!canContinue}
            onClick={() => setConfirmed(true)}
          >
            {common("continue")}
          </Button>
        </div>
      </div>
    </DashboardSheet>
  );
}
