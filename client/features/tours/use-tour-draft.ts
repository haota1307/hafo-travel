"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { HttpError } from "@/lib/http";
import { DraftSession } from "@/features/dashboard/draft-session";
import { useWriteTour, type TourReader } from "./tours.queries";
import type { TourLocale } from "./tours.schema";

export function useTourDraft(
  reader: TourReader,
  id: string,
  locale: TourLocale,
) {
  const { mutateAsync } = useWriteTour(reader, id);
  const [session] = useState(
    () =>
      new DraftSession(mutateAsync, (error) =>
        error instanceof HttpError ? error.status : undefined,
      ),
  );

  useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);

  const entry = session.read(locale);

  useEffect(() => {
    session.setActive(true);

    return () => session.setActive(false);
  }, [session]);

  return { session, entry };
}

export function draftStatus(
  entry: ReturnType<typeof useTourDraft>["entry"],
  version: number,
) {
  if (entry?.error) {
    return entry.error;
  }
  if (entry?.request) {
    return "workspace.saving";
  }
  if (entry?.dirty) {
    return "unsaved";
  }

  return version === 0 ? "workspace.draftEmpty" : "workspace.saved";
}
