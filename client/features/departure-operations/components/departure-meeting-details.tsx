"use client";

import { useFormatter, useTranslations } from "next-intl";

import type { DepartureMeeting } from "../departure-meeting.schema";

export function DepartureMeetingDetails({
  meeting,
  title,
}: {
  meeting?: DepartureMeeting | null;
  title?: string;
}) {
  const t = useTranslations("departureMeeting");
  const formatter = useFormatter();

  return (
    <div className="min-w-0 space-y-1 wrap-break-word">
      <h3 className="font-semibold">{title ?? t("title")}</h3>
      {meeting ? (
        <>
          <p>
            <time dateTime={meeting.date + "T" + meeting.time + ":00+07:00"}>
              {formatter.dateTime(new Date(meeting.date + "T00:00:00Z"), {
                dateStyle: "medium",
                timeZone: "UTC",
              })}
              {" · "}
              {meeting.time}
            </time>
          </p>
          <p className="font-medium">{meeting.locationName}</p>
          <p>{meeting.address}</p>
          {meeting.mapsUrl && (
            <p>
              <a
                href={meeting.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
              >
                {t("openMaps")}
              </a>
            </p>
          )}
          {meeting.contactPhone && (
            <p>
              <a
                href={"tel:" + meeting.contactPhone.replace(/[^+\d]/g, "")}
                className="underline underline-offset-4"
              >
                {meeting.contactPhone}
              </a>
            </p>
          )}
          {meeting.notes && (
            <p className="whitespace-pre-line">{meeting.notes}</p>
          )}
        </>
      ) : (
        <p className="text-muted-foreground">{t("missing")}</p>
      )}
    </div>
  );
}
