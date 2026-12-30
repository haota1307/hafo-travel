"use client";

import { TooltipButton } from "@/components/shared/tooltip-button";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Eye,
  Layers,
  Monitor,
  Pencil,
  Redo2,
  Smartphone,
  Undo2,
} from "lucide-react";
import {
  NextIntlClientProvider,
  useLocale,
  useTranslations,
  type AbstractIntlMessages,
} from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { RetreatPage } from "@/features/public-site/pages/retreat-page";
import { Link, useRouter } from "@/i18n/navigation";
import { HttpError } from "@/lib/http";
import { DraftSession } from "@/features/dashboard/draft-session";
import {
  usePublicTours,
  useTour,
  useUpdateGuestAgeRules,
  useWriteTour,
  type TourReader,
} from "../tours.queries";
import {
  blankTourPage,
  getTourLayout,
  newTourBlock,
  syncTourTitle,
  type UpdateGuestAgeRules,
  type TourLocale,
  type TourPage,
} from "../tours.schema";
import { TourVersionBadge } from "./tour-columns";
import { TourCanvas } from "./tour-canvas";
import { TourAgePolicyStatus } from "./tour-guest-age-rules";
import { TourLanguageSwitch } from "./tour-language-switch";

export function TourBuilder({
  id,
  preferredLocale,
  readOnly,
  reader,
  permissions,
  previewMessages,
}: {
  id: string;
  preferredLocale?: TourLocale;
  readOnly: boolean;
  reader: TourReader;
  permissions: string[];
  previewMessages?: Record<TourLocale, AbstractIntlMessages>;
}) {
  const t = useTranslations("tourManagement");
  const common = useTranslations("template");
  const uiLocale = useLocale() as TourLocale;
  const router = useRouter();
  const { container } = useDashboardLayout();
  const [locale, setLocale] = useState(preferredLocale ?? uiLocale);
  const [selected, select] = useState("intro");
  const [inspecting, inspect] = useState(false);
  const [structure, setStructure] = useState(false);
  const [preview, setPreview] = useState(false);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const access = usePagePermissions("tours", permissions);
  const canRead = access.canView;
  const canUpdate = access.can("tour.update");
  const canEdit = canUpdate && !readOnly;
  const canPublish = canEdit && access.can("tour.publish");
  const detail = useTour(reader, id, locale, canRead);
  const publicTours = usePublicTours(locale, canRead);
  const { mutateAsync } = useWriteTour(reader, id);
  const updateGuestAgeRules = useUpdateGuestAgeRules(reader, id);
  const [session] = useState(
    () =>
      new DraftSession(mutateAsync, (error) =>
        error instanceof HttpError ? error.status : undefined,
      ),
  );
  useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const entry = session.read(locale);
  const busy = uploading || Boolean(entry?.publishing);
  const pending = session.hasUnsaved || uploading;

  useEffect(() => {
    session.setActive(true);

    return () => session.setActive(false);
  }, [session]);

  useEffect(() => {
    if (!pending) {
      return;
    }

    function preventLeave(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    function checkLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }

      const link = event.target.closest<HTMLAnchorElement>("a[href]");

      if (!link || link.download || (link.target && link.target !== "_self")) {
        return;
      }

      const url = new URL(link.href, window.location.href);

      if (
        (url.pathname !== location.pathname ||
          url.search !== location.search ||
          url.origin !== location.origin) &&
        !window.confirm(t("discardEdits"))
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    function checkBack(event: NavigateEvent) {
      if (
        event.navigationType === "traverse" &&
        event.destination.sameDocument &&
        event.cancelable &&
        !window.confirm(t("discardEdits"))
      ) {
        event.preventDefault();
      }
    }

    window.addEventListener("beforeunload", preventLeave);
    document.addEventListener("click", checkLink, true);
    window.navigation?.addEventListener("navigate", checkBack);

    return () => {
      window.removeEventListener("beforeunload", preventLeave);
      document.removeEventListener("click", checkLink, true);
      window.navigation?.removeEventListener("navigate", checkBack);
    };
  }, [pending, t]);

  if (!canRead) {
    return <PageError status={403} />;
  }
  if (!detail.data) {
    if (detail.isError) {
      return (
        <PageError
          status={
            detail.error instanceof HttpError ? detail.error.status : undefined
          }
          onRetry={() => detail.refetch()}
          retrying={detail.isFetching}
        />
      );
    }

    return (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        {common("loading")}
      </p>
    );
  }

  const { tour, version, departures, fromPriceVnd, guestAgeRules, publicPath } =
    detail.data;
  const page =
    entry?.page ?? detail.data.page ?? blankTourPage(tour.durationDays);
  const publication = tour.locales.find((item) => item.locale === locale);
  const relatedOptions = (publicTours.data ?? []).filter(
    (item) => item.slug !== tour.slug,
  );
  const publicDetail = {
    slug: tour.slug,
    page,
    departures,
    fromPriceVnd,
    guestAgeRules,
  };

  function saveGuestAgeRules(rules: UpdateGuestAgeRules) {
    updateGuestAgeRules.mutate(rules, {
      onSuccess: () =>
        toast.add({ type: "success", title: t("guestAgeRules.saved") }),
      onError: () =>
        toast.add({ type: "error", title: t("guestAgeRules.saveFailed") }),
    });
  }

  function edit(next: TourPage) {
    if (!canEdit || entry?.publishing) {
      return;
    }

    const base = { ...page, layout: getTourLayout(page) };
    const updated = syncTourTitle(page, {
      ...next,
      layout: getTourLayout(next),
    });

    session.edit(locale, base, version, updated);
  }

  function showField(id: string) {
    setPreview(false);
    select(id);
    inspect(true);
  }

  async function publish() {
    if (!canPublish || busy) {
      return;
    }

    const layout = getTourLayout(page);
    const about = layout.blocks.find((block) => block.kind === "about");
    const missing = !page.title.trim()
      ? "intro"
      : !page.locationLabel.trim() || !(page.coverImage || page.images.length)
        ? "summary"
        : !about || about.hidden || !page.about.some((line) => line.trim())
          ? "about"
          : undefined;

    if (missing) {
      showField(missing);
      toast.add({ type: "error", title: t("workspace.publishHelp") });

      return;
    }
    if (
      page.durationDays !== undefined &&
      (!Number.isInteger(page.durationDays) ||
        page.durationDays < 1 ||
        page.durationDays > 365)
    ) {
      showField("summary");
      toast.add({ type: "error", title: t("fieldInvalid") });

      return;
    }
    if (await session.publish(locale, { ...page, layout }, version)) {
      toast.add({ type: "success", title: t("published") });
      router.refresh();
    }
  }

  async function loadLatest() {
    if (window.confirm(t("discardEdits"))) {
      const latest = await detail.refetch();

      if (latest.isSuccess) {
        session.reset(locale);
      }
    }
  }

  const languages = (
    <TourLanguageSwitch
      locale={locale}
      disabled={busy}
      hasError={(language) => Boolean(session.read(language)?.error)}
      onChange={(language) => {
        const url = new URL(window.location.href);
        url.searchParams.set("language", language);
        window.history.replaceState(window.history.state, "", url);
        setLocale(language);
        select("intro");
        inspect(false);
        setStructure(false);
      }}
    />
  );
  const back = (
    <TooltipButton
      variant="ghost"
      size="icon-sm"
      aria-label={t("back")}
      disabled={busy}
      nativeButton={false}
      render={<Link href="/dashboard/tours" />}
    >
      <ArrowLeft />
    </TooltipButton>
  );

  if (!canEdit) {
    const related = page.relatedSlugs.flatMap(
      (slug) => relatedOptions.find((item) => item.slug === slug) ?? [],
    );

    return (
      <>
        <div className="flex items-center gap-3">
          {back}
          <h1 className="text-2xl font-bold">{tour.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
          {languages}
          <TourVersionBadge state={publication} />
          {detail.data.agePolicySource && guestAgeRules && (
            <>
              <span className="text-sm font-medium wrap-anywhere">
                {detail.data.agePolicySource.name}
              </span>
              <TourAgePolicyStatus
                source={detail.data.agePolicySource}
                current={detail.data.currentAgePolicy}
                rules={guestAgeRules}
              />
            </>
          )}
          <div className="ms-auto flex gap-2">
            {publicPath && (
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
                      pathname: `/dashboard/tours/${id}`,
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
        {detail.data.page && previewMessages && (
          <div className="tour-preview-frame overflow-clip rounded-xl border">
            <div className="public-site tour-preview">
              <NextIntlClientProvider
                locale={locale}
                messages={previewMessages[locale]}
              >
                <RetreatPage
                  tour={publicDetail}
                  related={related}
                  canSubmitInquiry={false}
                />
              </NextIntlClientProvider>
            </div>
          </div>
        )}
      </>
    );
  }

  if (!container || !previewMessages) {
    return null;
  }

  const layout = getTourLayout(page);
  const about = layout.blocks.find((block) => block.kind === "about");
  const restoreAbout =
    inspecting && selected === "about" && (!about || about.hidden);
  const status = entry?.error
    ? t(entry.error)
    : entry?.request
      ? t("workspace.saving")
      : entry?.dirty
        ? t("unsaved")
        : version === 0
          ? t("workspace.draftEmpty")
          : t("workspace.saved");

  return createPortal(
    <section
      className="tour-workspace fixed inset-0 z-40 flex h-dvh min-h-0 flex-col bg-background text-foreground"
      aria-label={t("builder")}
    >
      <header className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2 sm:gap-3 sm:px-4">
        {back}
        <h1 className="max-w-52 truncate text-sm font-semibold lg:max-w-80">
          {page.title || tour.title}
        </h1>
        {languages}
        <span className="hidden lg:inline-flex">
          <TourVersionBadge state={publication} />
        </span>
        <LabeledTooltip label={status}>
          <span
            tabIndex={0}
            role="status"
            className="max-w-36 truncate text-xs text-muted-foreground"
          >
            {status}
          </span>
        </LabeledTooltip>
        <div className="ms-auto flex items-center gap-1">
          {publicPath && (
            <TooltipButton
              size="icon-sm"
              variant="ghost"
              nativeButton={false}
              aria-label={t("viewPublic")}
              render={
                <Link
                  href={publicPath}
                  locale={locale}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <ArrowUpRight />
            </TooltipButton>
          )}
          {!preview && (
            <>
              <Button
                className="md:hidden"
                size="icon-sm"
                variant="ghost"
                aria-label={t("workspace.outline")}
                disabled={busy}
                onClick={() => setStructure(true)}
              >
                <Layers />
              </Button>
              <TooltipButton
                size="icon-sm"
                variant="ghost"
                aria-label={t("workspace.undo")}
                disabled={busy || !entry?.past.length}
                onClick={() => session.history(locale, "past")}
              >
                <Undo2 />
              </TooltipButton>
              <TooltipButton
                size="icon-sm"
                variant="ghost"
                aria-label={t("workspace.redo")}
                disabled={busy || !entry?.future.length}
                onClick={() => session.history(locale, "future")}
              >
                <Redo2 />
              </TooltipButton>
            </>
          )}
          {preview && (
            <>
              {[false, true].map((mobile) => (
                <TooltipButton
                  key={String(mobile)}
                  size="icon-sm"
                  variant={mobile === mobilePreview ? "secondary" : "ghost"}
                  aria-pressed={mobile === mobilePreview}
                  aria-label={t(
                    mobile ? "workspace.mobile" : "workspace.desktop",
                  )}
                  onClick={() => setMobilePreview(mobile)}
                >
                  {mobile ? <Smartphone /> : <Monitor />}
                </TooltipButton>
              ))}
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => setPreview(!preview)}
          >
            {preview ? <Pencil /> : <Eye />}
            {t(preview ? "workspace.resume" : "workspace.preview")}
          </Button>
          {canPublish && (
            <Button
              size="sm"
              disabled={busy || entry?.error === "conflict"}
              onClick={() => void publish()}
            >
              {t("publish")}
            </Button>
          )}
        </div>
      </header>
      {entry?.error && (
        <div
          role="alert"
          className="flex items-center gap-3 border-b bg-card px-4 py-2 text-sm text-destructive"
        >
          {t(entry.error)}
          {entry.error !== "pageTooLarge" && (
            <Button
              variant="outline"
              size="xs"
              onClick={() =>
                entry.error === "conflict"
                  ? void loadLatest()
                  : entry.failedPublish
                    ? void publish()
                    : session.retry(locale)
              }
            >
              {t(entry.error === "conflict" ? "loadLatest" : "workspace.retry")}
            </Button>
          )}
        </div>
      )}
      {restoreAbout && (
        <div className="border-b px-4 py-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (!about && layout.blocks.length >= 40) {
                toast.add({ type: "error", title: t("workspace.blockLimit") });

                return;
              }

              edit({
                ...page,
                layout: {
                  ...layout,
                  blocks: about
                    ? layout.blocks.map((block) =>
                        block === about ? { ...block, hidden: false } : block,
                      )
                    : [newTourBlock("about"), ...layout.blocks],
                },
              });
            }}
          >
            {t("workspace.restoreAbout")}
          </Button>
        </div>
      )}
      <TourCanvas
        key={locale}
        reader={reader}
        tour={publicDetail}
        agePolicySource={detail.data.agePolicySource}
        currentAgePolicy={detail.data.currentAgePolicy}
        onSaveGuestAgeRules={canPublish ? saveGuestAgeRules : undefined}
        savingGuestAgeRules={updateGuestAgeRules.isPending}
        locale={locale}
        messages={previewMessages[locale]}
        relatedOptions={relatedOptions}
        permissions={permissions}
        change={edit}
        onBusy={setUploading}
        busy={busy}
        preview={preview}
        mobilePreview={mobilePreview}
        selected={selected}
        select={select}
        inspecting={inspecting}
        inspect={inspect}
        structure={structure}
        setStructure={setStructure}
      />
    </section>,
    container,
  );
}
