"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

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
    <Link
      className="text-primary underline"
      href={`/dashboard/inquiries?record=${encodeURIComponent(inquiryId)}`}
    >
      {t("sourceInquiry")}
    </Link>
  );
}
