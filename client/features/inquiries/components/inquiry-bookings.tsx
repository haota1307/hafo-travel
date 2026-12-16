"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { PageError } from "@/components/shared/page-error";
import { useInquiryBookings } from "@/features/bookings/bookings.queries";
import { BookingSheet } from "@/features/bookings/components/booking-sheet";
import { Link } from "@/i18n/navigation";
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
  const canRead =
    permissions.includes("UI:dashboard/bookings") &&
    permissions.includes("booking.get_all");
  const canCreate = [
    "UI:dashboard/bookings",
    "booking.create",
    "tour.get_all",
    "departure.get_all",
  ].every((permission) => permissions.includes(permission));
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
                <Link
                  key={booking.id}
                  className="text-primary underline"
                  href={`/dashboard/bookings?record=${encodeURIComponent(booking.id)}`}
                >
                  {booking.code} · {t(booking.status)}
                </Link>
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
          canConfirm={permissions.includes("booking.confirm")}
          canUpdate={permissions.includes("booking.update")}
          canAdjustPrice={permissions.includes("booking.adjust_price")}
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
