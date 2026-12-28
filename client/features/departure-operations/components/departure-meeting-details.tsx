"use client";

import { useTranslations } from "next-intl";

import { DetailList } from "@/features/dashboard/components/dashboard-sheet";
import { formatDateTime } from "@/lib/format-date-time";

import type { DepartureMeeting } from "../departure-meeting.schema";

export function DepartureMeetingTime({
  meeting,
  departureDate,
}: {
  meeting: DepartureMeeting;
  departureDate?: string;
}) {
  const dateTime = `${meeting.date}T${meeting.time}:00+07:00`;

  return (
    <time dateTime={dateTime}>
      {meeting.date === departureDate ? meeting.time : formatDateTime(dateTime)}
    </time>
  );
}

export function DepartureMeetingDetails({
  meeting,
  title,
}: {
  meeting?: DepartureMeeting | null;
  title?: string;
}) {
  const t = useTranslations("departureMeeting");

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
            { label: t("locationName"), value: meeting.locationName },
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
                        className="underline underline-offset-4"
                      >
                        {t("openMaps")}
                      </a>
                    ),
                  },
                ]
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
                        className="underline underline-offset-4"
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
