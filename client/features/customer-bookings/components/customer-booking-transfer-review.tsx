"use client";

import { useTranslations } from "next-intl";
import { PublicButton } from "@/features/public-site/components/public-button";

export function CustomerBookingTransferReview({ code }: { code: string }) {
  const t = useTranslations("publicSite.booking");

  return (
    <div role="status" className="space-y-2 rounded-xl border bg-muted p-4">
      <p className="font-semibold">{t("transferReviewTitle")}</p>
      <p>{t("transferReviewGuidance", { code })}</p>
      <PublicButton href="/contacts" variant="outline">
        {t("transferReviewContact")}
      </PublicButton>
    </div>
  );
}
