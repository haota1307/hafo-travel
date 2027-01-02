"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { useLocale, useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { PageHeading } from "@/components/shared/page-heading";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { CancellationCases } from "@/features/departure-operations/components/cancellation-cases";
import { canViewBookingCancellations } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import type { BookingReader } from "../bookings.queries";
import type { Booking } from "../bookings.schema";
import { BookingSheet } from "./booking-sheet";
import { replaceSearchParams } from "@/features/dashboard/replace-search-params";
import { BookingList } from "./booking-list";

function openRecord(id?: string, mode?: string) {
  replaceSearchParams({
    record: id,
    request: undefined,
    mode: id && mode !== "view" ? mode : undefined,
  });
}

export function BookingsScreen({
  reader,
  actorName,
  cancellations = false,
  permissions,
}: {
  reader: BookingReader;
  actorName?: string;
  cancellations?: boolean;
  permissions: string[];
}) {
  const t = useTranslations("dashboard.booking");

  const access = usePagePermissions("bookings", permissions);
  const customers = usePagePermissions("customers", permissions);
  const accounts = usePagePermissions("users", permissions);
  const inquiries = usePagePermissions("inquiries", permissions);

  const dashboard = useTranslations("dashboard");
  const operations = usePagePermissions("departure-operations", permissions);
  const locale = useLocale();
  const [creating, setCreating] = useState(false);
  const [source, setSource] = useState<Booking>();
  const params = useSearchParams();

  const recordId = z.uuid().safeParse(params.get("record")).data;
  const creatorAccess = {
    actorId: reader.actorId,
    actorName,
    canRead: permissions.includes("user.get_by_id"),
    canOpen: accounts.canView,
    canReadCustomer: customers.canViewDetails,
  };
  const editPermissions = {
    canConfirm: access.can("booking.confirm"),
    canUpdate: access.can("booking.update"),
    canAdjustPrice: access.can("booking.adjust_price"),
    canCancel: access.can("booking.cancel"),
    canChangeDeparture: access.can("booking.change_departure"),
  };

  if (
    !access.canView ||
    (cancellations && !canViewBookingCancellations(permissions))
  ) {
    return <PageError status={403} />;
  }

  function create(booking?: Booking) {
    setSource(booking);

    if (booking) {
      openRecord();
    }

    setCreating(true);
  }

  function close() {
    setCreating(false);
    setSource(undefined);
    openRecord();
  }

  return (
    <>
      {cancellations ? (
        <>
          <PageHeading
            title={dashboard("nav.booking-cancellations")}
            description={dashboard("descriptions.booking-cancellations")}
          />
          <CancellationCases
            permissions={permissions}
            reader={reader}
            canEdit={operations.can("departure_operation.update")}
            openBooking={openRecord}
          />
        </>
      ) : (
        <>
          <PageHeading
            title={t("title")}
            description={t("description")}
            action={
              access.canCreate && (
                <Button onClick={() => create()}>
                  <Plus />
                  {t("add")}
                </Button>
              )
            }
          />

          <BookingList
            openRecord={openRecord}
            reader={reader}
            permissions={permissions}
            creatorAccess={creatorAccess}
            canCreate={access.canCreate}
            onCreate={create}
            editPermissions={editPermissions}
          />
        </>
      )}
      {(creating || recordId) && (
        <BookingSheet
          onAction={(mode) => openRecord(recordId, mode)}
          permissions={permissions}
          key={recordId ?? "create"}
          id={recordId}
          requestId={z.uuidv4().safeParse(params.get("request")).data}
          creatorAccess={creatorAccess}
          canReadInquiry={inquiries.canView}
          canReadCustomers={permissions.includes("customer.get_all")}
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
