"use client";

import { createContext, useContext, useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { buildRecords, type DashboardData } from "../records";

type DashboardSampleData = {
  data: DashboardData;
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
  const data = useMemo(
    () => buildRecords(t, publicT, locale),
    [t, publicT, locale],
  );

  return (
    <DashboardSampleDataContext.Provider value={{ data }}>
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
