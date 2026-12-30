"use client";

import { useLocale, useTranslations } from "next-intl";

import { DetailList } from "@/features/dashboard/components/dashboard-sheet";
import { formatDateTime } from "@/lib/format-date-time";

import type { DepartureMeeting } from "../departure-meeting.schema";

export function DepartureMeetingTime({
  meeting,
}: {
  meeting: DepartureMeeting;
}) {
  const dateTime = `${meeting.date}T${meeting.time}:00+07:00`;

  return <time dateTime={dateTime}>{formatDateTime(dateTime)}</time>;
}

export function DepartureMeetingDetails({
  meeting,
  title,
  showTranslations = false,
}: {
  meeting?: DepartureMeeting | null;
  title?: string;
  showTranslations?: boolean;
}) {
  const t = useTranslations("departureMeeting");
  const point = useTranslations("meetingPoints");
  const english = useLocale() === "en" && !showTranslations;
  const directions =
    (english && meeting?.directionsEn) || meeting?.directionsVi;

  return (
    <div className="grid min-w-0 gap-2">
      <h3 className="font-semibold">{title ?? t("title")}</h3>
      {meeting ? (
        <DetailList
          items={[
            {
              label: t("date"),
              value: <DepartureMeetingTime meeting={meeting} />,
            },
            {
              label: t("locationName"),
              value:
                (english && meeting.locationNameEn) || meeting.locationName,
            },
            ...(showTranslations && meeting.locationNameEn
              ? [{ label: t("locationNameEn"), value: meeting.locationNameEn }]
              : []),
            { label: t("address"), value: meeting.address },
            ...(meeting.mapsUrl
              ? [
                  {
                    label: t("mapsUrl"),
                    value: (
                      <a
                        href={meeting.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-table-action focus-visible:text-table-action"
                      >
                        {t("openMaps")}
                      </a>
                    ),
                  },
                ]
              : []),
            ...(directions
              ? [
                  {
                    label: showTranslations
                      ? point("directionsVi")
                      : t("directions"),
                    value: directions,
                  },
                ]
              : []),
            ...(showTranslations && meeting.directionsEn
              ? [{ label: point("directionsEn"), value: meeting.directionsEn }]
              : []),
            ...(meeting.contactPhone
              ? [
                  {
                    label: t("contactPhone"),
                    value: (
                      <a
                        href={
                          "tel:" + meeting.contactPhone.replace(/[^+\d]/g, "")
                        }
                        className="hover:text-table-action focus-visible:text-table-action"
                      >
                        {meeting.contactPhone}
                      </a>
                    ),
                  },
                ]
              : []),
            ...(meeting.notes
              ? [{ label: t("notes"), value: meeting.notes }]
              : []),
          ]}
        />
      ) : (
        <p className="rounded-lg border px-3 py-2.5 text-muted-foreground">
          {t("missing")}
        </p>
      )}
    </div>
  );
}
