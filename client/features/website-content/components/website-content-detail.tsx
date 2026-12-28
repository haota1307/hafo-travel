"use client";

import { TooltipButton } from "@/components/shared/tooltip-button";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

import type { ContentLocale } from "../website-content.schema";

type WebsiteContentStatus =
  "missing" | "draft" | "published" | "publishedWithDraft";

export function WebsiteContentStatusBadge({
  status,
}: {
  status: WebsiteContentStatus;
}) {
  const t = useTranslations("websiteContent");
  const tone =
    status === "published"
      ? "success"
      : status === "publishedWithDraft"
        ? "warning"
        : "neutral";

  return <StatusBadge tone={tone}>{t(status)}</StatusBadge>;
}

export function WebsiteContentDetail({
  id,
  title,
  locale,
  languages,
  status,
  deleted,
  publicPath,
  canUpdate,
  actions,
  children,
}: {
  id: string;
  title: string;
  locale: ContentLocale;
  languages: ReactNode;
  status: WebsiteContentStatus;
  deleted: boolean;
  publicPath?: string;
  canUpdate: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const t = useTranslations("websiteContent");

  return (
    <>
      <div className="flex items-center gap-3">
        <TooltipButton
          variant="ghost"
          size="icon-sm"
          aria-label={t("back")}
          nativeButton={false}
          render={
            <Link
              href={{
                pathname: "/dashboard/content",
                query: { language: locale },
              }}
            />
          }
        >
          <ArrowLeft />
        </TooltipButton>
        <h1 className="text-2xl font-bold">{title}</h1>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
        {languages}
        <WebsiteContentStatusBadge status={status} />
        {deleted && <StatusBadge tone="neutral">{t("deleted")}</StatusBadge>}
        <div className="ms-auto flex gap-2">
          {actions}
          {publicPath &&
            (status === "published" || status === "publishedWithDraft") && (
              <Button
                variant="ghost"
                size="sm"
                nativeButton={false}
                render={
                  <Link
                    href={publicPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    locale={locale}
                  />
                }
              >
                {t("viewPublic")}
                <ArrowUpRight />
              </Button>
            )}
          {canUpdate && (
            <Button
              size="sm"
              nativeButton={false}
              render={
                <Link
                  href={{
                    pathname: `/dashboard/content/${id}`,
                    query: { language: locale },
                  }}
                />
              }
            >
              {t("edit")}
            </Button>
          )}
        </div>
      </div>
      {status === "missing" ? (
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          {t("missing")}
        </div>
      ) : (
        <div className="tour-preview-frame overflow-clip rounded-xl border">
          <div className="public-site tour-preview">{children}</div>
        </div>
      )}
    </>
  );
}
