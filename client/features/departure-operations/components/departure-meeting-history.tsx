"use client";

import { useTranslations } from "next-intl";
import { z } from "zod";

import { DepartureMeetingSchema } from "../departure-meeting.schema";
import { DepartureMeetingDetails } from "./departure-meeting-details";

const meetingChangeSchema = z.object({
  previous: DepartureMeetingSchema.nullable(),
  next: DepartureMeetingSchema,
});

export function DepartureMeetingHistory({
  detailsJson,
}: {
  detailsJson: string;
}) {
  const t = useTranslations("departureMeeting");
  const change = z
    .string()
    .transform((value, context) => {
      try {
        return JSON.parse(value) as unknown;
      } catch {
        context.addIssue({
          code: "custom",
          message: "Invalid history details",
        });

        return z.NEVER;
      }
    })
    .pipe(meetingChangeSchema)
    .safeParse(detailsJson);

  if (!change.success) {
    return null;
  }

  return (
    <details className="rounded-md border p-3">
      <summary className="cursor-pointer text-sm">{t("viewChanges")}</summary>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <DepartureMeetingDetails
          showTranslations
          title={t("previous")}
          meeting={change.data.previous}
        />
        <DepartureMeetingDetails
          showTranslations
          title={t("next")}
          meeting={change.data.next}
        />
      </div>
    </details>
  );
}
