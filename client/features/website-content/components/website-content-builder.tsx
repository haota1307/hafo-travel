"use client";

import { TooltipButton } from "@/components/shared/tooltip-button";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  NextIntlClientProvider,
  useLocale,
  useMessages,
  useTranslations,
  type AbstractIntlMessages,
} from "next-intl";
import {
  ArrowLeft,
  ArrowUpRight,
  Eye,
  Layers,
  Monitor,
  Pencil,
  Plus,
  Redo2,
  Smartphone,
  Undo2,
  X,
} from "lucide-react";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { SheetTitle } from "@/components/ui/sheet";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { DraftSession } from "@/features/dashboard/draft-session";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { MediaConfirmationError } from "@/features/media/media.api";
import { useUploadMedia } from "@/features/media/media.queries";
import { TourDevicePreview } from "@/features/tours/components/tour-device-preview";
import { usePublicTours } from "@/features/tours/tours.queries";
import { useIsMobile } from "@/hooks/use-mobile";
import { Link, useRouter } from "@/i18n/navigation";
import { HttpError } from "@/lib/http";
import { cn } from "@/lib/utils";
import {
  usePublishedExperiences,
  useUnpublishWebsiteContent,
  useWebsiteContentDetail,
  useWebsiteContentLinkOptions,
  useWebsiteContentLinks,
  useWriteWebsiteContent,
  type ContentReader,
} from "../website-content.queries";
import {
  experienceItems,
  maxContentBlocks,
  type ContentBlock,
  type ContentData,
  type ContentLocale,
} from "../website-content.schema";
import {
  WebsiteContentDetail,
  WebsiteContentStatusBadge,
} from "./website-content-detail";
import {
  requiredContentBlockTypes,
  WebsiteContentOutline,
} from "./website-content-outline";
import { WebsiteContentProperties } from "./website-content-properties";
import { WebsiteContentView } from "./website-content-view";

const genericTypes = ["text", "image", "image-text", "gallery"] as const;

const emptyPage: ContentData = {
  title: "",
  slug: "",
  description: "",
  blocks: [],
};

type SidePanel = "properties" | "add";

type ImageTarget = {
  locale: ContentLocale;
  blockId: string;
  itemIndex?: number;
  itemCount: number;
  originalImage: string;
};

function newBlock(type: string): ContentBlock {
  return {
    id: crypto.randomUUID(),
    type,
    hidden: false,
    title: "",
    text: "",
    image: "",
    fields: {},
    items: [],
    links: [],
  };
}

function matchingImageBlock(
  page: ContentData,
  locale: ContentLocale,
  target: ImageTarget,
) {
  const block = page.blocks.find((item) => item.id === target.blockId);

  if (!block || locale !== target.locale) {
    return undefined;
  }
  if (target.itemIndex === undefined) {
    return block.image === target.originalImage ? block : undefined;
  }

  const item = block.items[target.itemIndex];

  if (
    !item ||
    block.items.length !== target.itemCount ||
    (item.image ?? "") !== target.originalImage
  ) {
    return undefined;
  }

  return block;
}

export function WebsiteContentBuilder({
  id,
  preferredLocale,
  readOnly,
  permissions,
  reader,
  previewMessages,
  previewSettings,
}: {
  id: string;
  preferredLocale?: ContentLocale;
  readOnly: boolean;
  permissions: string[];
  reader: ContentReader;
  previewMessages?: Record<ContentLocale, AbstractIntlMessages>;
  previewSettings?: { email: string; phone: string };
}) {
  const t = useTranslations("websiteContent");
  const workspace = useTranslations("websiteContent.workspace");
  const messages = useMessages();
  const uiLocale = useLocale() === "en" ? "en" : "vi";
  const router = useRouter();
  const { container } = useDashboardLayout();
  const isMobile = useIsMobile();
  const canvas = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageBlock = useRef<string>(undefined);
  const [locale, setLocale] = useState<ContentLocale>(
    preferredLocale ?? uiLocale,
  );
  const [selected, setSelected] = useState<string | null>();
  const [scrollTarget, setScrollTarget] = useState<{ blockId?: string }>();
  const [panel, setPanel] = useState<SidePanel>();
  const [structure, setStructure] = useState(false);
  const [preview, setPreview] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const [failedConfirmation, setFailedConfirmation] = useState<{
    mediaId: string;
    target: ImageTarget;
  }>();
  const upload = useUploadMedia();
  const access = usePagePermissions("content", permissions);
  const canRead = access.canView;
  const detail = useWebsiteContentDetail(reader, id, locale, canRead);
  const canUpdate =
    access.can("website-content.update") && !detail.data?.summary.archived;
  const canEdit = canUpdate && !readOnly;
  const hasPublishPermission = access.can("website-content.publish");
  const canPublish = canEdit && hasPublishPermission;
  const canUpload = permissions.includes("media.upload");
  const showHome = canRead && detail.data?.summary.key === "home";
  const tours = usePublicTours(locale, showHome);
  const publishedExperiences = usePublishedExperiences(locale, showHome);
  const links = useWebsiteContentLinks(reader, locale, canRead);
  const options = useWebsiteContentLinkOptions(
    reader,
    locale,
    canRead && canEdit && panel === "properties",
  );
  const unpublish = useUnpublishWebsiteContent(id, locale);
  const { mutateAsync: write } = useWriteWebsiteContent(reader, id);
  const [session] = useState(
    () =>
      new DraftSession(write, (error) =>
        error instanceof HttpError ? error.status : undefined,
      ),
  );
  useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const entry = session.read(locale);
  const pending = session.hasUnsaved || uploading;

  useEffect(() => {
    session.setActive(true);

    return () => session.setActive(false);
  }, [session]);

  useEffect(() => {
    if (!scrollTarget) {
      return;
    }

    if (scrollTarget.blockId) {
      canvas.current
        ?.querySelector(
          `[data-content-block="${CSS.escape(scrollTarget.blockId)}"]`,
        )
        ?.scrollIntoView({ block: "center" });
    } else {
      canvas.current?.scrollTo({ top: 0 });
    }
  }, [scrollTarget]);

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

      if (
        link &&
        !link.closest("[data-content-surface]") &&
        !link.download &&
        (!link.target || link.target === "_self") &&
        !window.confirm(workspace("discard"))
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener("beforeunload", preventLeave);
    document.addEventListener("click", checkLink, true);

    return () => {
      window.removeEventListener("beforeunload", preventLeave);
      document.removeEventListener("click", checkLink, true);
    };
  }, [pending, workspace]);

  if (!canRead) {
    return <PageError status={403} />;
  }

  if (!detail.data) {
    return detail.isError ? (
      <PageError
        status={
          detail.error instanceof HttpError ? detail.error.status : undefined
        }
        onRetry={() => detail.refetch()}
        retrying={detail.isFetching}
      />
    ) : (
      <p role="status">{workspace("loading")}</p>
    );
  }

  const { summary, version } = detail.data;
  const page = entry?.page ?? detail.data.page ?? emptyPage;
  const retryConfirmation =
    failedConfirmation &&
    matchingImageBlock(page, locale, failedConfirmation.target)
      ? failedConfirmation
      : undefined;
  const block =
    page.blocks.find((item) => item.id === selected) ??
    (selected === undefined ? page.blocks[0] : undefined);
  const publishedVersion = summary.locales.find(
    (item) => item.locale === locale,
  )?.publishedVersion;
  const savedVersion = Math.max(entry?.version ?? 0, version);
  const isPublished = publishedVersion != null;
  const publicPath = isPublished ? summary.path || undefined : undefined;
  const status = isPublished
    ? savedVersion > publishedVersion
      ? "publishedWithDraft"
      : "published"
    : savedVersion > 0
      ? "draft"
      : "missing";
  const canUnpublish =
    hasPublishPermission &&
    !readOnly &&
    !summary.archived &&
    summary.kind === "page" &&
    isPublished;
  const busy = uploading || Boolean(entry?.publishing) || unpublish.isPending;
  const linkMap = links.data ?? {};
  const title =
    page.title ||
    (savedVersion > 0 || !canEdit ? summary.title : "") ||
    workspace("untitled");
  const availableTypes = [
    ...genericTypes,
    ...(["terms", "privacy"].includes(summary.key)
      ? (["legal-section"] as const)
      : []),
  ];
  const saveStatus = entry?.error
    ? workspace(entry.error)
    : entry?.request || entry?.publishing
      ? workspace("saving")
      : entry?.dirty
        ? workspace("unsaved")
        : savedVersion > 0
          ? workspace("saved")
          : t("missing");

  function changeLanguage(language: ContentLocale) {
    const url = new URL(window.location.href);
    url.searchParams.set("language", language);

    window.history.replaceState(window.history.state, "", url);
    setSelected(undefined);
    setScrollTarget(undefined);
    setPanel(undefined);
    setStructure(false);
    setUploadError(false);
    setLocale(language);
  }

  function edit(next: ContentData) {
    if (canEdit && !busy) {
      if (
        failedConfirmation?.target.locale === locale &&
        !matchingImageBlock(next, locale, failedConfirmation.target)
      ) {
        setFailedConfirmation(undefined);
      }

      session.edit(locale, page, version, next);
    }
  }

  function updateBlock(blockId: string, patch: Partial<ContentBlock>) {
    const current = session.read(locale)?.page ?? page;

    if (!current.blocks.some((item) => item.id === blockId)) {
      return;
    }

    edit({
      ...current,
      blocks: current.blocks.map((item) =>
        item.id === blockId ? { ...item, ...patch } : item,
      ),
    });
  }

  function navigate(blockId: string | undefined) {
    setSelected(blockId ?? null);
    setStructure(false);
    setScrollTarget({ blockId });
  }

  function inspect(blockId: string | undefined) {
    setSelected(blockId ?? null);
    setStructure(false);
    setPanel("properties");
  }

  function move(from: number, to: number) {
    if (
      from === to ||
      from < 0 ||
      to < 0 ||
      from >= page.blocks.length ||
      to >= page.blocks.length
    ) {
      return;
    }

    const blocks = page.blocks.slice();
    const [moved] = blocks.splice(from, 1);
    blocks.splice(to, 0, moved);
    edit({ ...page, blocks });
  }

  function add(type: string) {
    if (page.blocks.length >= maxContentBlocks) {
      return;
    }

    const next = newBlock(type);

    edit({ ...page, blocks: [...page.blocks, next] });
    navigate(next.id);
    setPanel("properties");
  }

  function duplicate(blockId: string) {
    const index = page.blocks.findIndex((item) => item.id === blockId);
    const source = page.blocks[index];

    if (
      !source ||
      requiredContentBlockTypes.has(source.type) ||
      page.blocks.length >= maxContentBlocks
    ) {
      return;
    }

    const clone = { ...structuredClone(source), id: crypto.randomUUID() };
    const blocks = page.blocks.slice();
    blocks.splice(index + 1, 0, clone);

    edit({ ...page, blocks });
    navigate(clone.id);
  }

  function toggle(blockId: string) {
    const target = page.blocks.find((item) => item.id === blockId);

    if (target && !requiredContentBlockTypes.has(target.type)) {
      updateBlock(blockId, { hidden: !target.hidden });
    }
  }

  function remove(blockId: string) {
    const index = page.blocks.findIndex((item) => item.id === blockId);
    const target = page.blocks[index];

    if (!target || requiredContentBlockTypes.has(target.type)) {
      return;
    }

    const blocks = page.blocks.filter((item) => item.id !== blockId);

    edit({ ...page, blocks });
    navigate((blocks[index] ?? blocks[index - 1])?.id);
  }

  async function publish() {
    if (canPublish && (await session.publish(locale, page, version))) {
      router.refresh();
    }
  }

  async function retry() {
    if (entry?.error === "conflict") {
      if (window.confirm(workspace("discard"))) {
        const result = await detail.refetch();

        if (result.isSuccess) {
          session.reset(locale);
        }
      }
    } else if (entry?.failedPublish) {
      await publish();
    } else {
      session.retry(locale);
    }
  }

  function selectImage(file: File, blockId: string, itemIndex?: number) {
    const target = page.blocks.find((item) => item.id === blockId);

    if (!target) {
      return;
    }

    void uploadImage(file, {
      blockId,
      itemIndex,
      locale,
      itemCount: target.items.length,
      originalImage:
        itemIndex === undefined
          ? target.image
          : (target.items[itemIndex]?.image ?? ""),
    });
  }

  async function uploadImage(source: File | string, target: ImageTarget) {
    if (busy || !canUpload) {
      return;
    }

    setUploading(true);
    setUploadError(false);
    setFailedConfirmation(undefined);

    try {
      const image = await upload.mutateAsync(source);
      const current = session.read(locale)?.page ?? page;
      const match = matchingImageBlock(current, locale, target);

      if (match) {
        updateBlock(
          target.blockId,
          target.itemIndex === undefined
            ? { image: image.url }
            : {
                items: match.items.map((item, index) =>
                  index === target.itemIndex
                    ? { ...item, image: image.url }
                    : item,
                ),
              },
        );
      }
    } catch (error) {
      if (error instanceof MediaConfirmationError) {
        setFailedConfirmation({ mediaId: error.mediaId, target });
      } else {
        setUploadError(true);
      }
    } finally {
      setUploading(false);
    }
  }

  function replaceImage(blockId: string) {
    imageBlock.current = blockId;
    fileInput.current?.click();
  }

  const languages = (
    <div
      role="group"
      aria-label={workspace("locale")}
      className="inline-flex gap-1 rounded-md border p-0.5"
    >
      {(["vi", "en"] as const).map((language) => (
        <Button
          key={language}
          size="xs"
          variant={language === locale ? "default" : "ghost"}
          aria-pressed={language === locale}
          disabled={busy}
          onClick={() => changeLanguage(language)}
        >
          {language.toUpperCase()}
          {session.read(language)?.error && <span aria-hidden="true">•</span>}
        </Button>
      ))}
    </div>
  );

  const unpublishAction = canUnpublish && (
    <Button
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={() => {
        if (window.confirm(workspace("confirmUnpublish"))) {
          unpublish.mutate();
        }
      }}
    >
      {workspace("unpublish")}
    </Button>
  );

  const rendered = (
    <NextIntlClientProvider
      key={locale}
      locale={locale}
      messages={{ ...messages, ...previewMessages?.[locale] }}
    >
      <div
        data-content-surface
        onSubmitCapture={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onClickCapture={(event) => {
          const anchor = (event.target as Element).closest<HTMLAnchorElement>(
            "a[href]",
          );

          if (!anchor) {
            return;
          }

          event.preventDefault();
          event.stopPropagation();

          if (
            anchor.hash &&
            anchor.getAttribute("href")?.startsWith("#") &&
            (!canEdit || preview)
          ) {
            anchor.ownerDocument
              .getElementById(anchor.hash.slice(1))
              ?.scrollIntoView();
          }
        }}
      >
        <WebsiteContentView
          content={{
            id,
            key: summary.key,
            locale,
            page,
            path: summary.path,
            localizedPaths: {},
            redirect: false,
          }}
          links={linkMap}
          tours={tours.data ?? []}
          experiences={experienceItems(
            publishedExperiences.data?.page.blocks.find(
              (item) => item.type === "experience-cards",
            ),
          )}
          settings={previewSettings}
          editing={
            canEdit && !preview
              ? {
                  selected: block?.id,
                  disabled: busy,
                  select: setSelected,
                  update: updateBlock,
                  replaceImage: canUpload
                    ? replaceImage
                    : (blockId) => inspect(blockId),
                  inspect,
                }
              : undefined
          }
        />
      </div>
    </NextIntlClientProvider>
  );

  if (!canEdit) {
    return (
      <>
        {unpublish.isError && (
          <p role="alert" className="text-sm text-destructive">
            {t("failed")}
          </p>
        )}
        <WebsiteContentDetail
          id={id}
          title={title}
          locale={locale}
          languages={languages}
          status={status}
          deleted={summary.archived}
          publicPath={publicPath}
          canUpdate={canUpdate}
          actions={unpublishAction}
        >
          {rendered}
        </WebsiteContentDetail>
      </>
    );
  }

  if (!container) {
    return null;
  }

  const outline = (
    <WebsiteContentOutline
      blocks={page.blocks}
      selected={block?.id}
      busy={busy}
      select={navigate}
      inspect={() => inspect(block?.id)}
      add={() => {
        setStructure(false);
        setPanel("add");
      }}
      move={move}
      duplicate={duplicate}
      toggle={toggle}
      remove={remove}
    />
  );

  const panelTitle =
    panel === "add" ? workspace("addBlock") : workspace("properties");
  const panelContent =
    panel === "add" ? (
      availableTypes.map((type) => (
        <Button
          key={type}
          variant="ghost"
          className="justify-start"
          onClick={() => add(type)}
        >
          {t(`blockTypes.${type}`)}
          <Plus className="ms-auto" />
        </Button>
      ))
    ) : (
      <WebsiteContentProperties
        key={`${locale}-${block?.id ?? "page"}`}
        page={page}
        kind={summary.kind}
        block={block}
        links={linkMap}
        options={options.data?.items ?? []}
        changePage={edit}
        changeBlock={updateBlock}
        uploadImage={canUpload ? selectImage : undefined}
      />
    );

  return createPortal(
    <section
      className="content-workspace fixed inset-0 z-40 flex h-dvh min-h-0 flex-col bg-background text-foreground"
      aria-label={t("edit")}
    >
      <header className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2 sm:gap-3 sm:px-4">
        <TooltipButton
          variant="ghost"
          size="icon-sm"
          nativeButton={false}
          aria-label={t("back")}
          disabled={busy}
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
        <h1 className="max-w-52 truncate text-sm font-semibold lg:max-w-80">
          {title}
        </h1>
        {languages}
        <span className="hidden lg:inline-flex">
          <WebsiteContentStatusBadge status={status} />
        </span>
        <LabeledTooltip label={saveStatus}>
          <span
            tabIndex={0}
            role="status"
            className="max-w-36 truncate text-xs text-muted-foreground"
          >
            {saveStatus}
          </span>
        </LabeledTooltip>
        <div className="ms-auto flex flex-wrap items-center gap-1">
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
          {preview ? (
            <>
              <TooltipButton
                size="icon-sm"
                variant={!mobile ? "secondary" : "ghost"}
                aria-pressed={!mobile}
                aria-label={workspace("desktop")}
                onClick={() => setMobile(false)}
              >
                <Monitor />
              </TooltipButton>
              <TooltipButton
                size="icon-sm"
                variant={mobile ? "secondary" : "ghost"}
                aria-pressed={mobile}
                aria-label={workspace("mobile")}
                onClick={() => setMobile(true)}
              >
                <Smartphone />
              </TooltipButton>
            </>
          ) : (
            <>
              <Button
                className="md:hidden"
                size="icon-sm"
                variant="ghost"
                aria-label={workspace("outline")}
                disabled={busy}
                onClick={() => setStructure(true)}
              >
                <Layers />
              </Button>
              <TooltipButton
                size="icon-sm"
                variant="ghost"
                aria-label={workspace("undo")}
                disabled={busy || !entry?.past.length}
                onClick={() => session.history(locale, "past")}
              >
                <Undo2 />
              </TooltipButton>
              <TooltipButton
                size="icon-sm"
                variant="ghost"
                aria-label={workspace("redo")}
                disabled={busy || !entry?.future.length}
                onClick={() => session.history(locale, "future")}
              >
                <Redo2 />
              </TooltipButton>
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => setPreview(!preview)}
          >
            {preview ? <Pencil /> : <Eye />}
            {workspace(preview ? "resume" : "preview")}
          </Button>
          {canPublish && (
            <Button
              size="sm"
              disabled={busy || entry?.error === "conflict"}
              onClick={() => void publish()}
            >
              {workspace("publish")}
            </Button>
          )}
          {unpublishAction}
        </div>
      </header>
      {entry?.error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 text-sm text-destructive"
        >
          {workspace(entry.error)}
          {entry.error !== "pageTooLarge" && (
            <Button
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={() => void retry()}
            >
              {workspace(entry.error === "conflict" ? "latest" : "retry")}
            </Button>
          )}
        </div>
      )}
      {retryConfirmation && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-sm text-destructive"
        >
          {workspace("confirmFailed")}
          <Button
            variant="outline"
            size="xs"
            disabled={busy || !canUpload}
            onClick={() =>
              void uploadImage(
                retryConfirmation.mediaId,
                retryConfirmation.target,
              )
            }
          >
            {workspace("retryConfirmation")}
          </Button>
        </div>
      )}
      {(uploadError || unpublish.isError) && (
        <p role="alert" className="border-b px-4 py-2 text-sm text-destructive">
          {uploadError ? workspace("uploadFailed") : t("failed")}
        </p>
      )}
      {preview ? (
        <div className="min-h-0 flex-1">
          <TourDevicePreview
            key={locale}
            mobile={mobile}
            title={workspace("preview")}
            locale={locale}
          >
            {rendered}
          </TourDevicePreview>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          {!isMobile && (
            <aside className="w-52 shrink-0 border-e bg-card xl:w-60">
              {outline}
            </aside>
          )}
          {isMobile && structure && (
            <DashboardSheet onClose={() => setStructure(false)}>
              <SheetTitle className="sr-only">
                {workspace("outline")}
              </SheetTitle>
              {outline}
            </DashboardSheet>
          )}
          <div
            ref={canvas}
            className="min-w-0 flex-1 overflow-auto overscroll-contain bg-muted p-2 sm:p-4"
          >
            <div className="tour-preview-frame overflow-clip rounded-lg border bg-card">
              <div
                className={cn(
                  "public-site tour-preview",
                  busy && "pointer-events-none",
                )}
              >
                {rendered}
              </div>
            </div>
          </div>
          {panel &&
            (isMobile ? (
              <DashboardSheet
                pending={busy}
                onClose={() => setPanel(undefined)}
              >
                <SheetTitle className="border-b p-4 pe-12">
                  {panelTitle}
                </SheetTitle>
                <fieldset disabled={busy} className="grid gap-3 p-4">
                  {panelContent}
                </fieldset>
              </DashboardSheet>
            ) : (
              <aside className="flex w-64 shrink-0 flex-col border-s bg-card xl:w-80">
                <div className="flex items-center justify-between gap-2 border-b p-3">
                  <h2 className="truncate font-semibold">{panelTitle}</h2>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={workspace("close")}
                    onClick={() => setPanel(undefined)}
                  >
                    <X />
                  </Button>
                </div>
                <fieldset
                  disabled={busy}
                  className="grid min-h-0 min-w-0 gap-4 overflow-auto p-4"
                >
                  {panelContent}
                </fieldset>
              </aside>
            ))}
          <input
            ref={fileInput}
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp,image/svg+xml"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              const blockId = imageBlock.current;
              event.currentTarget.value = "";
              imageBlock.current = undefined;

              if (file && blockId) {
                selectImage(file, blockId);
              }
            }}
          />
        </div>
      )}
    </section>,
    container,
  );
}
