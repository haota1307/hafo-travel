"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, LoaderCircle } from "lucide-react";
import {
  NextIntlClientProvider,
  useLocale,
  useTranslations,
  type AbstractIntlMessages,
} from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { RetreatPage } from "@/features/public-site/pages/retreat-page";
import { Link, useRouter } from "@/i18n/navigation";
import { HttpError } from "@/lib/http";
import { tourSections, type TourSection } from "../tour-sections";
import {
  usePublicTours,
  useTour,
  useWriteTour,
  type TourReader,
} from "../tours.queries";
import { blankTourPage, type TourLocale, type TourPage } from "../tours.schema";
import { TourSectionEditor } from "./tour-section-editor";
import { TourVersionBadge } from "./tour-columns";

type LocalEdits = Partial<
  Record<TourLocale, { version: number; page: TourPage }>
>;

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
  const dashboard = useTranslations("dashboard");
  const uiLocale = useLocale() as TourLocale;
  const router = useRouter();
  const [locale, setLocale] = useState(preferredLocale ?? uiLocale);
  const [section, setSection] = useState<TourSection>("intro");
  const [editorOpen, setEditorOpen] = useState(false);
  const [edits, setEdits] = useState<LocalEdits>({});
  const [conflicts, setConflicts] = useState<
    Partial<Record<TourLocale, boolean>>
  >({});
  const [uploading, setUploading] = useState(false);
  const preview = useRef<HTMLDivElement>(null);
  const canRead = permissions.includes("tour.get_all");
  const canUpdate = permissions.includes("tour.update");
  const canEdit = canUpdate && !readOnly;
  const canPublish = canEdit && permissions.includes("tour.publish");
  const detail = useTour(reader, id, locale, canRead);
  const publicTours = usePublicTours(locale, canRead);
  const write = useWriteTour(reader, id, locale);
  const hasConflict = Boolean(conflicts[locale]);
  const busy =
    uploading || write.isPending || (hasConflict && detail.isFetching);
  const hasEdits = Boolean(edits.vi || edits.en);

  useEffect(() => {
    if (!hasEdits && !busy) {
      return;
    }

    function leavesEditor(href: string) {
      const current = window.location;
      const destination = new URL(href, current.href);

      return (
        destination.origin === current.origin &&
        (destination.pathname !== current.pathname ||
          destination.search !== current.search)
      );
    }

    function preventLeave(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    function checkLink(event: MouseEvent) {
      if (
        !hasEdits ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }

      const link = event.target.closest<HTMLAnchorElement>("a[href]");

      if (
        !link ||
        (link.target && link.target !== "_self") ||
        link.hasAttribute("download") ||
        !leavesEditor(link.href) ||
        window.confirm(t("discardEdits"))
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
    }

    function checkBack(event: NavigateEvent) {
      if (
        hasEdits &&
        event.navigationType === "traverse" &&
        event.destination.sameDocument &&
        event.cancelable &&
        leavesEditor(event.destination.url) &&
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
  }, [hasEdits, busy, t]);

  if (!canRead) {
    return <PageError status={403} />;
  }

  const tour = detail.data?.tour;
  const draft = edits[locale];
  const savedPage = detail.data?.page;
  const page = draft?.page ?? savedPage ?? blankTourPage(tour?.durationDays);
  const hasCover = Boolean(page.coverImage || page.images.length);
  const publication = tour?.locales.find((entry) => entry.locale === locale);
  const canSaveDraft =
    detail.isSuccess &&
    !busy &&
    !hasConflict &&
    (draft !== undefined || detail.data.version === 0);
  const relatedOptions = (publicTours.data ?? []).filter(
    ({ slug }) => slug !== tour?.slug,
  );
  const related = page.relatedSlugs.flatMap(
    (slug) => relatedOptions.find((option) => option.slug === slug) ?? [],
  );

  function selectSection(next: TourSection) {
    setSection(next);
    preview.current
      ?.querySelector(`[data-tour-section="${next}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }

  function openEditor(next: TourSection) {
    if (busy) {
      return;
    }

    setSection(next);
    setEditorOpen(true);
  }

  function closeEditor() {
    setEditorOpen(false);
  }

  function update<K extends keyof TourPage>(key: K, value: TourPage[K]) {
    setEdits((current) => {
      const previous = current[locale]?.page ?? page;
      const next = { ...previous, [key]: value };

      if (key === "title" && typeof value === "string") {
        if (
          previous.headline.length === 1 &&
          previous.headline[0] === previous.title
        ) {
          next.headline = [value];
        }
        if (
          previous.cardTitle.length === 1 &&
          previous.cardTitle[0] === previous.title
        ) {
          next.cardTitle = [value];
        }
      }

      return {
        ...current,
        [locale]: {
          page: next,
          version: current[locale]?.version ?? detail.data?.version ?? 0,
        },
      };
    });
  }

  function save(publish: boolean) {
    if (!detail.data || busy || !canEdit || (publish && !canPublish)) {
      return;
    }
    if (
      page.durationDays !== undefined &&
      (!Number.isInteger(page.durationDays) ||
        page.durationDays < 1 ||
        page.durationDays > 365)
    ) {
      openEditor("summary");
      toast.add({ type: "error", title: t("fieldInvalid") });

      return;
    }
    if (
      publish &&
      (!page.title.trim() ||
        !page.about.some((paragraph) => paragraph.trim()) ||
        !page.locationLabel.trim() ||
        !hasCover)
    ) {
      const missingSection = !page.title.trim()
        ? "intro"
        : !page.locationLabel.trim() || !hasCover
          ? "summary"
          : "about";

      openEditor(missingSection);
      toast.add({ type: "error", title: t("publishRequired") });

      return;
    }

    const version = draft?.version ?? detail.data.version;
    write.mutate(
      { version, page, publish },
      {
        onSuccess: () => {
          setEdits((current) => ({ ...current, [locale]: undefined }));
          setConflicts((current) => ({ ...current, [locale]: false }));
          closeEditor();
          toast.add({
            type: "success",
            title: t(publish ? "published" : "draftSaved"),
          });

          if (publish) {
            router.refresh();
          }
        },
        onError: (error) => {
          if (error instanceof HttpError && error.status === 409) {
            setEdits((current) => ({
              ...current,
              [locale]: current[locale] ?? { page, version },
            }));
            setConflicts((current) => ({ ...current, [locale]: true }));
          } else {
            toast.add({ type: "error", title: t("saveFailed") });
          }
        },
      },
    );
  }

  async function loadLatest() {
    if (!window.confirm(t("discardEdits"))) {
      return;
    }

    const latest = await detail.refetch();

    if (latest.isSuccess) {
      setEdits((current) => ({ ...current, [locale]: undefined }));
      setConflicts((current) => ({ ...current, [locale]: false }));
    }
  }

  const conflictNotice = hasConflict && (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive p-3"
    >
      <p className="text-sm text-destructive">{t("conflict")}</p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => void loadLatest()}
      >
        {t("loadLatest")}
      </Button>
    </div>
  );

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start"
        disabled={busy}
        onClick={() => {
          if (!hasEdits || window.confirm(t("discardEdits"))) {
            router.push("/dashboard/tours");
          }
        }}
      >
        <ArrowLeft /> {t("back")}
      </Button>
      <PageHeading
        title={tour?.title || t("builder")}
        description={t(canEdit ? "builderDescription" : "viewDescription")}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex gap-1"
            role="group"
            aria-label={t("contentLanguage")}
          >
            {(["vi", "en"] as const).map((language) => (
              <Button
                key={language}
                type="button"
                size="sm"
                variant={language === locale ? "default" : "outline"}
                aria-pressed={language === locale}
                disabled={busy}
                onClick={() => setLocale(language)}
              >
                {language.toUpperCase()}
              </Button>
            ))}
          </div>
          {tour && <TourVersionBadge state={publication} />}
          {draft && (
            <span className="text-xs text-muted-foreground">
              {t("unsaved")}
            </span>
          )}
        </div>
        {detail.isSuccess && (
          <div className="flex flex-wrap items-center gap-2">
            {publication?.publishedAt && tour && (
              <Button
                size="sm"
                variant="ghost"
                nativeButton={false}
                render={
                  <Link
                    href={`/${tour.slug}`}
                    locale={locale}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                {t("viewPublic")} <ArrowUpRight />
              </Button>
            )}
            {readOnly && canUpdate && (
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
            {canEdit && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canSaveDraft}
                onClick={() => save(false)}
              >
                {t("saveDraft")}
              </Button>
            )}
            {canPublish && (
              <Button
                type="button"
                size="sm"
                disabled={busy || hasConflict}
                onClick={() => save(true)}
              >
                {write.isPending && <LoaderCircle className="animate-spin" />}{" "}
                {t("publish")}
              </Button>
            )}
          </div>
        )}
      </div>
      {!editorOpen && conflictNotice}
      {detail.isPending && (
        <p role="status" className="p-4 text-sm text-muted-foreground">
          {common("loading")}
        </p>
      )}
      {detail.isError && !detail.data && !draft && (
        <PageError
          status={
            detail.error instanceof HttpError ? detail.error.status : undefined
          }
          onRetry={() => detail.refetch()}
          retrying={detail.isFetching}
        />
      )}
      {tour && previewMessages && (savedPage || canEdit) && (
        <div className="min-w-0 overflow-hidden rounded-xl border">
          {canEdit && (
            <nav
              aria-label={t("sectionNavigation")}
              className="flex grow flex-wrap gap-1.5 border-b bg-card p-2"
            >
              {tourSections.map((value) => (
                <Button
                  key={value}
                  variant={section === value ? "secondary" : "ghost"}
                  size="xs"
                  type="button"
                  aria-pressed={section === value}
                  disabled={busy}
                  onClick={() => selectSection(value)}
                >
                  {t(`sections.${value}`)}
                </Button>
              ))}
            </nav>
          )}
          <div className="tour-preview-frame">
            <div
              className="public-site tour-preview"
              ref={preview}
              data-selected-section={canEdit ? section : undefined}
            >
              <NextIntlClientProvider
                locale={locale}
                messages={previewMessages[locale]}
              >
                <RetreatPage
                  tour={{
                    slug: tour.slug,
                    page,
                    publishedLocales: [],
                    departures: [],
                  }}
                  related={related}
                  preview={
                    canEdit
                      ? {
                          section,
                          select: openEditor,
                        }
                      : undefined
                  }
                />
              </NextIntlClientProvider>
            </div>
          </div>
        </div>
      )}
      {canEdit && editorOpen && (
        <DashboardSheet onClose={closeEditor} pending={busy}>
          <SheetHeader className="gap-1 border-b p-5 pe-12">
            <SheetDescription>{t("sectionEditor")}</SheetDescription>
            <SheetTitle className="text-xl font-semibold">
              {t(`sections.${section}`)}
            </SheetTitle>
          </SheetHeader>
          <div className="grid gap-4 px-5 pb-6">
            {conflictNotice}
            <fieldset disabled={busy} className="grid min-w-0 gap-4">
              <TourSectionEditor
                key={`${locale}-${section}`}
                page={page}
                section={section}
                update={update}
                canUpload={permissions.includes("media.upload")}
                onBusy={setUploading}
                relatedOptions={relatedOptions}
              />
            </fieldset>
            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={closeEditor}
              >
                {dashboard("cancel")}
              </Button>
              <Button
                type="button"
                disabled={!canSaveDraft}
                onClick={() => save(false)}
              >
                {t("saveDraft")}
              </Button>
            </div>
          </div>
        </DashboardSheet>
      )}
    </>
  );
}
