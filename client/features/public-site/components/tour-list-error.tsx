"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { PublicButton } from "./public-button";

export function TourListError() {
  const t = useTranslations("publicSite.tourList");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div role="alert" className="space-y-5 py-16 text-center">
      <p>{t("error")}</p>
      <PublicButton
        disabled={pending}
        withArrow={false}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? t("loading") : t("retry")}
      </PublicButton>
    </div>
  );
}
