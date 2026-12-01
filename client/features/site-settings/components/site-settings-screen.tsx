"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { HttpError } from "@/lib/http";

import { useGetSiteSettings } from "../site-settings.queries";
import {
  SiteSettingsForm,
  type SiteSettingsEditorProps,
} from "./site-settings-form";

export function SiteSettingsScreen(props: SiteSettingsEditorProps) {
  const t = useTranslations("siteSettings");
  const dashboard = useTranslations("dashboard");
  const [activeSection, setActiveSection] = useState("branding");
  const query = useGetSiteSettings();

  function reload() {
    void query.refetch({ throwOnError: true }).catch(() => {
      toast.add({ type: "error", title: t("loadFailed") });
    });
  }

  return (
    <section className="space-y-6">
      <PageHeading
        title={dashboard("nav.site-settings")}
        description={t("description")}
      />
      <Separator />
      {query.isLoading && (
        <div
          role="status"
          aria-label={t("loading")}
          className="space-y-4 md:ms-48 lg:ms-60"
        >
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-36 max-w-xl" />
        </div>
      )}
      {query.data === undefined && query.isError && (
        <PageError
          status={
            query.error instanceof HttpError ? query.error.status : undefined
          }
          description={t("loadFailed")}
          onRetry={reload}
          retrying={query.isFetching}
        />
      )}
      {query.data !== undefined && (
        <SiteSettingsForm
          key={query.data?.version ?? 0}
          {...props}
          settings={query.data}
          activeSection={activeSection}
          onSectionChange={setActiveSection}
          onReload={reload}
          reloading={query.isFetching}
        />
      )}
    </section>
  );
}
