"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  NextIntlClientProvider,
  useLocale,
  type AbstractIntlMessages,
} from "next-intl";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageError } from "@/components/shared/page-error";
import { useUploadMedia } from "@/features/media/media.queries";
import { usePublicTours } from "@/features/tours/tours.queries";
import { TourDevicePreview } from "@/features/tours/components/tour-device-preview";
import { TourTextField } from "@/features/tours/components/tour-editor-fields";
import { Link, useRouter } from "@/i18n/navigation";
import { HttpError } from "@/lib/http";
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
  type ContentBlock,
  type ContentData,
  type ContentLocale,
} from "../website-content.schema";
import { WebsiteContentView } from "./website-content-view";
import { DraftSession } from "@/features/dashboard/draft-session";

const strings = {
  vi: {
    back: "Quay lại",
    title: "Tiêu đề",
    slug: "Đường dẫn",
    description: "Mô tả",
    blocks: "Khối nội dung",
    text: "Nội dung",
    image: "Ảnh",
    add: "Thêm khối",
    remove: "Xóa",
    clone: "Nhân bản",
    up: "Lên",
    down: "Xuống",
    hide: "Ẩn",
    show: "Hiện",
    preview: "Xem trước",
    edit: "Chỉnh sửa",
    publish: "Đăng",
    unpublish: "Gỡ đăng",
    saving: "Đang lưu…",
    saved: "Đã lưu",
    unsaved: "Chưa lưu",
    conflict:
      "Nội dung đã thay đổi ở phiên khác. Nội dung bạn đang nhập vẫn được giữ lại.",
    failed: "Không thể lưu. Nội dung bạn đang nhập vẫn được giữ lại.",
    retry: "Thử lại",
    latest: "Tải bản mới nhất",
    discard: "Bỏ nội dung chưa lưu?",
    locale: "Ngôn ngữ nội dung",
    desktop: "Máy tính",
    mobile: "Điện thoại",
    links: "Liên kết",
    label: "Nhãn",
    target: "Trang đích",
    external: "URL ngoài",
    missing: "Trang đích chưa đăng bằng ngôn ngữ này.",
    items: "Mục",
    addItem: "Thêm mục",
    upload: "Tải ảnh lên",
    uploadFailed: "Không thể tải ảnh lên",
    published: "Đã đăng",
    draft: "Bản nháp",
    noTranslation: "Chưa có bản dịch",
    required: "Khối chức năng bắt buộc",
    loading: "Đang tải…",
    confirmUnpublish: "Gỡ đăng ngôn ngữ này?",
    fields: "Trường nội dung",
  },
  en: {
    back: "Back",
    title: "Title",
    slug: "Slug",
    description: "Description",
    blocks: "Content blocks",
    text: "Text",
    image: "Image",
    add: "Add block",
    remove: "Remove",
    clone: "Duplicate",
    up: "Move up",
    down: "Move down",
    hide: "Hide",
    show: "Show",
    preview: "Preview",
    edit: "Edit",
    publish: "Publish",
    unpublish: "Unpublish",
    saving: "Saving…",
    saved: "Saved",
    unsaved: "Unsaved",
    conflict:
      "This content changed in another session. Your edits have been kept.",
    failed: "Could not save. Your edits have been kept.",
    retry: "Retry",
    latest: "Load latest",
    discard: "Discard unsaved changes?",
    locale: "Content language",
    desktop: "Desktop",
    mobile: "Mobile",
    links: "Links",
    label: "Label",
    target: "Destination page",
    external: "External URL",
    missing: "The destination is not published in this language.",
    items: "Items",
    addItem: "Add item",
    upload: "Upload image",
    uploadFailed: "Could not upload image",
    published: "Published",
    draft: "Draft",
    noTranslation: "No translation",
    required: "Required functional block",
    loading: "Loading…",
    confirmUnpublish: "Unpublish this language?",
    fields: "Content fields",
  },
};

const requiredTypes = new Set([
  "featured-retreats",
  "experience-cards",
  "contact-form",
  "legal-contact",
]);
const genericTypes = ["text", "image", "image-text", "gallery"];

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u0111\u0110]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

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
  const uiLocale = useLocale() === "en" ? "en" : "vi";
  const t = strings[uiLocale];
  const [locale, setLocale] = useState<ContentLocale>(
    preferredLocale ?? uiLocale,
  );
  const [selected, setSelected] = useState<string>();
  const [preview, setPreview] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const router = useRouter();
  const upload = useUploadMedia();
  const canRead = permissions.includes("website-content.read");
  const canEdit = permissions.includes("website-content.update") && !readOnly;
  const canPublish =
    permissions.includes("website-content.publish") && !readOnly;
  const detail = useWebsiteContentDetail(reader, id, locale, canRead);
  const showPreview = preview || !canEdit;
  const showHomePreview =
    canRead && showPreview && detail.data?.summary.key === "home";
  const tours = usePublicTours(locale, showHomePreview);
  const publishedExperiences = usePublishedExperiences(locale, showHomePreview);
  const links = useWebsiteContentLinks(reader, locale, canRead);
  const options = useWebsiteContentLinkOptions(reader, locale, canRead);
  const unpublish = useUnpublishWebsiteContent(id, locale);
  const { mutateAsync: write } = useWriteWebsiteContent(id);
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
        !link.download &&
        (!link.target || link.target === "_self") &&
        !window.confirm(t.discard)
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
  }, [pending, t]);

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
      <p role="status">{t.loading}</p>
    );
  }

  const { summary, version } = detail.data;
  const page: ContentData = entry?.page ??
    detail.data.page ?? { title: "", slug: "", description: "", blocks: [] };
  const block = page.blocks.find((item) => item.id === selected);
  const publication = summary.locales.find((item) => item.locale === locale);
  const busy = uploading || Boolean(entry?.publishing);
  const linkMap = links.data ?? {};

  function edit(next: ContentData) {
    if (canEdit && !busy) {
      session.edit(locale, page, version, next);
    }
  }

  function updateBlock(patch: Partial<ContentBlock>) {
    edit({
      ...page,
      blocks: page.blocks.map((item) =>
        item.id === selected ? { ...item, ...patch } : item,
      ),
    });
  }

  function move(index: number, offset: number) {
    const blocks = page.blocks.slice();
    const target = index + offset;

    if (target < 0 || target >= blocks.length) {
      return;
    }

    [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
    edit({ ...page, blocks });
  }

  async function publish() {
    if (await session.publish(locale, page, version)) {
      router.refresh();
    }
  }

  async function uploadImage(file: File, change: (url: string) => void) {
    setUploading(true);
    setUploadError(false);

    try {
      const image = await upload.mutateAsync(file);
      change(image.url);
    } catch {
      setUploadError(true);
    } finally {
      setUploading(false);
    }
  }

  function imageInput(value: string, change: (value: string) => void) {
    return (
      <div className="grid gap-2">
        <TourTextField label={t.image} value={value} onChange={change} />
        {permissions.includes("media.upload") && (
          <label className="text-sm">
            {t.upload}
            <input
              className="block w-full text-sm"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/svg+xml"
              disabled={busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";

                if (file) {
                  void uploadImage(file, change);
                }
              }}
            />
          </label>
        )}
        {uploadError && (
          <p role="alert" className="text-sm text-destructive">
            {t.uploadFailed}
          </p>
        )}
      </div>
    );
  }

  return (
    <section className="grid min-h-[70vh] gap-4">
      <header className="flex flex-wrap items-center gap-2 border-b pb-3">
        <Button
          variant="ghost"
          size="icon-sm"
          nativeButton={false}
          aria-label={t.back}
          render={<Link href="/dashboard/content" />}
        >
          <ArrowLeft />
        </Button>
        <h1 className="max-w-60 truncate font-semibold">
          {page.title || summary.title}
        </h1>
        <div role="group" aria-label={t.locale} className="flex gap-1">
          {(["vi", "en"] as const).map((language) => (
            <Button
              key={language}
              size="xs"
              variant={language === locale ? "default" : "outline"}
              disabled={busy}
              onClick={() => {
                const url = new URL(window.location.href);
                url.searchParams.set("language", language);
                window.history.replaceState(window.history.state, "", url);
                setLocale(language);
                setSelected(undefined);
              }}
            >
              {language.toUpperCase()}
              {session.read(language)?.error && " •"}
            </Button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">
          {publication?.publishedVersion
            ? t.published
            : publication?.version
              ? t.draft
              : t.noTranslation}
          {publication?.publishedVersion &&
          publication.version !== publication.publishedVersion
            ? ` · ${t.draft}`
            : ""}
        </span>
        <span role="status" className="text-xs text-muted-foreground">
          {entry?.request ? t.saving : entry?.dirty ? t.unsaved : t.saved}
        </span>
        <div className="ms-auto flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPreview(!preview)}
          >
            {preview ? t.edit : t.preview}
          </Button>
          {preview && (
            <>
              <Button
                size="sm"
                variant={!mobile ? "secondary" : "ghost"}
                onClick={() => setMobile(false)}
              >
                {t.desktop}
              </Button>
              <Button
                size="sm"
                variant={mobile ? "secondary" : "ghost"}
                onClick={() => setMobile(true)}
              >
                {t.mobile}
              </Button>
            </>
          )}
          {canPublish && (
            <Button
              size="sm"
              disabled={busy || entry?.error === "conflict"}
              onClick={() => void publish()}
            >
              {t.publish}
            </Button>
          )}
          {canPublish &&
            summary.kind === "page" &&
            publication?.publishedVersion && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy || unpublish.isPending}
                onClick={() => {
                  if (window.confirm(t.confirmUnpublish)) {
                    unpublish.mutate();
                  }
                }}
              >
                {t.unpublish}
              </Button>
            )}
        </div>
      </header>
      {entry?.error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 text-sm text-destructive"
        >
          {entry.error === "conflict" ? t.conflict : t.failed}
          <Button
            variant="outline"
            size="xs"
            onClick={() => {
              if (entry.error === "conflict") {
                if (window.confirm(t.discard)) {
                  void detail.refetch().then((result) => {
                    if (result.isSuccess) {
                      session.reset(locale);
                    }
                  });
                }
              } else if (entry.failedPublish) {
                void publish();
              } else {
                session.retry(locale);
              }
            }}
          >
            {entry.error === "conflict" ? t.latest : t.retry}
          </Button>
        </div>
      )}
      {unpublish.isError && (
        <p role="alert" className="text-destructive">
          {t.failed}
        </p>
      )}
      {preview || !canEdit ? (
        <div className="h-[70vh] overflow-hidden rounded-lg border">
          <TourDevicePreview mobile={mobile} title={t.preview} locale={locale}>
            <NextIntlClientProvider
              locale={locale}
              messages={previewMessages?.[locale]}
            >
              <div
                onSubmitCapture={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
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
                />
              </div>
            </NextIntlClientProvider>
          </TourDevicePreview>
        </div>
      ) : (
        <div className="grid min-h-0 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="grid content-start gap-3 rounded-lg border p-3">
            <h2 className="font-medium">{t.blocks}</h2>
            {page.blocks.map((item, index) => (
              <div key={item.id} className="grid gap-1 rounded-md border p-2">
                <Button
                  className="justify-start truncate"
                  size="sm"
                  variant={selected === item.id ? "secondary" : "ghost"}
                  onClick={() => setSelected(item.id)}
                >
                  {item.title || item.type}
                  {item.hidden && ` (${t.hide})`}
                </Button>
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t.up}
                    disabled={index === 0 || busy}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t.down}
                    disabled={index === page.blocks.length - 1 || busy}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  {!requiredTypes.has(item.type) && (
                    <>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={item.hidden ? t.show : t.hide}
                        onClick={() =>
                          edit({
                            ...page,
                            blocks: page.blocks.map((current) =>
                              current.id === item.id
                                ? { ...current, hidden: !current.hidden }
                                : current,
                            ),
                          })
                        }
                      >
                        {item.hidden ? <Eye /> : <EyeOff />}
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t.clone}
                        onClick={() => {
                          const clone = {
                            ...structuredClone(item),
                            id: crypto.randomUUID(),
                          };
                          const blocks = page.blocks.slice();
                          blocks.splice(index + 1, 0, clone);
                          edit({ ...page, blocks });
                          setSelected(clone.id);
                        }}
                      >
                        <Copy />
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t.remove}
                        onClick={() => {
                          edit({
                            ...page,
                            blocks: page.blocks.filter(
                              (current) => current.id !== item.id,
                            ),
                          });

                          if (selected === item.id) {
                            setSelected(undefined);
                          }
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  )}
                  {requiredTypes.has(item.type) && (
                    <span className="text-xs text-muted-foreground">
                      {t.required}
                    </span>
                  )}
                </div>
              </div>
            ))}
            <div className="grid gap-1">
              {[
                ...genericTypes,
                ...(["terms", "privacy"].includes(summary.key)
                  ? ["legal-section"]
                  : []),
              ].map((type) => (
                <Button
                  key={type}
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const next = newBlock(type);
                    edit({ ...page, blocks: [...page.blocks, next] });
                    setSelected(next.id);
                  }}
                >
                  <Plus /> {t.add}: {type}
                </Button>
              ))}
            </div>
          </aside>
          <div className="grid content-start gap-5 rounded-lg border p-4">
            <TourTextField
              label={t.title}
              value={page.title}
              onChange={(title) =>
                edit({
                  ...page,
                  title,
                  slug:
                    summary.kind === "page" &&
                    (!page.slug || page.slug === slugify(page.title))
                      ? slugify(title)
                      : page.slug,
                })
              }
            />
            <TourTextField
              label={t.slug}
              value={page.slug}
              onChange={(slug) => edit({ ...page, slug })}
            />
            <TourTextField
              label={t.description}
              value={page.description}
              multiline
              onChange={(description) => edit({ ...page, description })}
            />
            {block && (
              <>
                <h2 className="border-t pt-4 font-semibold">{block.type}</h2>
                <TourTextField
                  label={t.title}
                  value={block.title}
                  onChange={(title) => updateBlock({ title })}
                />
                <TourTextField
                  label={t.text}
                  value={block.text}
                  multiline
                  onChange={(text) => updateBlock({ text })}
                />
                {imageInput(block.image, (image) => updateBlock({ image }))}
                {Object.entries(block.fields).map(([key, value]) => (
                  <TourTextField
                    key={key}
                    label={key}
                    value={value}
                    multiline
                    onChange={(next) =>
                      updateBlock({ fields: { ...block.fields, [key]: next } })
                    }
                  />
                ))}
                <h3 className="font-medium">{t.items}</h3>
                {block.items.map((item, index) => (
                  <div key={index} className="grid gap-2 rounded-md border p-3">
                    {Object.entries(item).map(([key, value]) =>
                      key === "image" ? (
                        <div key={key}>
                          {imageInput(value, (next) =>
                            updateBlock({
                              items: block.items.map((current, position) =>
                                position === index
                                  ? { ...current, [key]: next }
                                  : current,
                              ),
                            }),
                          )}
                        </div>
                      ) : (
                        <TourTextField
                          key={key}
                          label={key}
                          value={value}
                          multiline
                          onChange={(next) =>
                            updateBlock({
                              items: block.items.map((current, position) =>
                                position === index
                                  ? { ...current, [key]: next }
                                  : current,
                              ),
                            })
                          }
                        />
                      ),
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateBlock({
                          items: block.items.filter(
                            (_, position) => position !== index,
                          ),
                        })
                      }
                    >
                      {t.remove}
                    </Button>
                  </div>
                ))}
                {(block.type === "gallery" ||
                  block.type === "experience-cards") && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      updateBlock({
                        items: [
                          ...block.items,
                          block.type === "gallery"
                            ? { image: "", alt: "" }
                            : {
                                name: "",
                                specialty: "",
                                location: "",
                                setting: "",
                                pace: "",
                                bio: "",
                                image: "",
                              },
                        ],
                      })
                    }
                  >
                    {t.addItem}
                  </Button>
                )}
                <h3 className="font-medium">{t.links}</h3>
                {block.links.map((link, index) => (
                  <div key={index} className="grid gap-2 rounded-md border p-3">
                    <TourTextField
                      label={t.label}
                      value={link.label}
                      onChange={(label) =>
                        updateBlock({
                          links: block.links.map((current, position) =>
                            position === index
                              ? { ...current, label }
                              : current,
                          ),
                        })
                      }
                    />
                    <label className="grid gap-1 text-sm">
                      {t.target}
                      <select
                        className="h-9 rounded-md border bg-background px-2"
                        value={link.pageId}
                        onChange={(event) =>
                          updateBlock({
                            links: block.links.map((current, position) =>
                              position === index
                                ? {
                                    ...current,
                                    pageId: event.target.value,
                                    href: event.target.value
                                      ? ""
                                      : current.href,
                                  }
                                : current,
                            ),
                          })
                        }
                      >
                        <option value="">{t.external}</option>
                        {(options.data?.items ?? []).map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.title}
                          </option>
                        ))}
                        {link.pageId &&
                          !(options.data?.items ?? []).some(
                            (option) => option.id === link.pageId,
                          ) && (
                            <option value={link.pageId}>{link.pageId}</option>
                          )}
                      </select>
                    </label>
                    {link.pageId ? (
                      !linkMap[link.pageId] && (
                        <p className="text-sm text-destructive">{t.missing}</p>
                      )
                    ) : (
                      <TourTextField
                        label={t.external}
                        value={link.href}
                        onChange={(href) =>
                          updateBlock({
                            links: block.links.map((current, position) =>
                              position === index
                                ? { ...current, href }
                                : current,
                            ),
                          })
                        }
                      />
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateBlock({
                          links: block.links.filter(
                            (_, position) => position !== index,
                          ),
                        })
                      }
                    >
                      {t.remove}
                    </Button>
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    updateBlock({
                      links: [
                        ...block.links,
                        { label: "", href: "", pageId: "" },
                      ],
                    })
                  }
                >
                  {t.add}: {t.links}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
