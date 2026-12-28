"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { PageError } from "@/components/shared/page-error";
import { useInquiryBookings } from "@/features/bookings/bookings.queries";
import { BookingSheet } from "@/features/bookings/components/booking-sheet";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import { dashboardPath } from "@/features/dashboard/sections";
import { HttpError } from "@/lib/http";
import type { InquiryReader } from "../inquiries.queries";
import type { Inquiry } from "../inquiries.schema";

export function InquiryBookings({
  inquiry,
  reader,
  permissions,
}: {
  inquiry: Inquiry;
  reader: InquiryReader;
  permissions: string[];
}) {
  const t = useTranslations("dashboard.booking");
  const locale = useLocale();
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState(1);
  const bookings = usePagePermissions("bookings", permissions);
  const canRead = bookings.canView;
  const canCreate =
    bookings.canCreate &&
    permissions.includes("tour.get_all") &&
    permissions.includes("departure.get_all");
  const linked = useInquiryBookings(reader, locale, inquiry.id, page, canRead);

  if (!canRead && !canCreate) {
    return null;
  }

  return (
    <section className="grid gap-3">
      <h3 className="font-semibold">{t("relatedBookings")}</h3>
      {canRead && (
        <>
          {linked.isPending && <p role="status">{t("loading")}</p>}
          {linked.isError && (
            <PageError
              className="min-h-32"
              status={
                linked.error instanceof HttpError
                  ? linked.error.status
                  : undefined
              }
              onRetry={() => linked.refetch()}
            />
          )}
          {linked.data && (
            <>
              {!linked.data.items.length && (
                <p className="text-sm text-muted-foreground">
                  {t("noRelatedBookings")}
                </p>
              )}
              {linked.data.items.map((booking) => (
                <p key={booking.id}>
                  <DashboardRecordLink
                    href={dashboardPath("bookings", booking.id)}
                  >
                    {booking.code}
                  </DashboardRecordLink>
                  {" · "}
                  {t(booking.status)}
                </p>
              ))}
              {linked.data.total > 10 && (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    {t("previous")}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={page * 10 >= linked.data.total}
                    onClick={() => setPage(page + 1)}
                  >
                    {t("next")}
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
      {canCreate && (
        <Button variant="outline" onClick={() => setCreating(true)}>
          {t("createFromInquiry")}
        </Button>
      )}
      {creating && (
        <BookingSheet
          canReadCustomers={permissions.includes("customer.get_all")}
          reader={reader}
          canConfirm={bookings.can("booking.confirm")}
          canUpdate={bookings.can("booking.update")}
          canAdjustPrice={bookings.can("booking.adjust_price")}
          locale={locale}
          tourSlug={inquiry.retreatSlug}
          initialValues={{
            inquiryId: inquiry.id,
            name: inquiry.name,
            email: inquiry.email ?? "",
            phoneNumber: inquiry.phoneNumber ?? "",
            departureId: inquiry.departureSelection?.departureId ?? "",
            adultCount: inquiry.departureSelection?.adultCount ?? 1,
            childCount: inquiry.departureSelection?.childCount ?? 0,
            infantCount: inquiry.departureSelection?.infantCount ?? 0,
          }}
          onClose={() => setCreating(false)}
          onCreated={() => setCreating(false)}
        />
      )}
    </section>
  );
}
