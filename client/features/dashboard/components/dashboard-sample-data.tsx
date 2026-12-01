"use client";

import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  buildRecords,
  type DashboardData,
  type SampleChanges,
} from "../records";

const storageKey = "dashboard-preview-inquiries-v1";
let fallback = "";
let usingMemory = false;

function snapshot() {
  if (usingMemory) {
    return fallback;
  }

  try {
    return window.sessionStorage.getItem(storageKey) ?? fallback;
  } catch {
    return fallback;
  }
}

function readChanges(raw: string): SampleChanges {
  try {
    const value = JSON.parse(raw);

    if (
      value &&
      value.publication &&
      typeof value.publication === "object" &&
      !Array.isArray(value.publication)
    ) {
      return { publication: value.publication };
    }
  } catch {
    return {};
  }

  return {};
}

function subscribe(notify: () => void) {
  window.addEventListener(storageKey, notify);

  return () => window.removeEventListener(storageKey, notify);
}

function updateChanges(transform: (previous: SampleChanges) => SampleChanges) {
  fallback = JSON.stringify(transform(readChanges(snapshot())));

  try {
    window.sessionStorage.setItem(storageKey, fallback);
  } catch {
    usingMemory = true;
  }

  window.dispatchEvent(new Event(storageKey));
}

type DashboardSampleData = {
  data: DashboardData;
  changePublication: (ids: string[], value: string) => void;
};

const DashboardSampleDataContext = createContext<DashboardSampleData | null>(
  null,
);

export function DashboardSampleDataProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = useLocale();
  const t = useTranslations("dashboard");
  const publicT = useTranslations("publicSite");
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  const changes = useMemo(() => readChanges(raw), [raw]);
  const data = useMemo(
    () => buildRecords(t, publicT, locale, changes),
    [t, publicT, locale, changes],
  );

  function changePublication(ids: string[], value: string) {
    updateChanges((previous) => ({
      ...previous,
      publication: {
        ...previous.publication,
        ...Object.fromEntries(ids.map((id) => [id, value])),
      },
    }));
  }

  return (
    <DashboardSampleDataContext.Provider
      value={{
        data,
        changePublication,
      }}
    >
      {children}
    </DashboardSampleDataContext.Provider>
  );
}

export function useDashboardSampleData() {
  const context = useContext(DashboardSampleDataContext);

  if (!context) {
    throw new Error("Dashboard sample data provider is missing.");
  }

  return context;
}
