import { useTranslations } from "next-intl";
import type { TourPage } from "./tours.schema";

export function useTourDuration() {
  const t = useTranslations("publicSite");

  return ({
    durationDays: days,
    durationNights: nights,
  }: Pick<TourPage, "durationDays" | "durationNights">) => {
    if (!days) {
      return "";
    }

    return nights === undefined
      ? t("tourDuration", { count: days })
      : t("tourDurationWithNights", { days, nights });
  };
}
