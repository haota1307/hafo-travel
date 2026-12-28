"use client";

import { useTranslations } from "next-intl";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import { dashboardPath } from "@/features/dashboard/sections";

export function BookingInquiryLink({
  inquiryId,
  allowed,
}: {
  inquiryId?: string;
  allowed: boolean;
}) {
  const t = useTranslations("dashboard.booking");

  if (!inquiryId || !allowed) {
    return null;
  }

  return (
    <DashboardRecordLink href={dashboardPath("inquiries", inquiryId)}>
      {t("sourceInquiry")}
    </DashboardRecordLink>
  );
}
