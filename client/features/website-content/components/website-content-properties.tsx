"use client";

import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { TooltipButton } from "@/components/shared/tooltip-button";
import { Button } from "@/components/ui/button";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { maxFeaturedTours } from "@/features/public-site/sections/featured-retreats";
import { TourTextField } from "@/features/tours/components/tour-editor-fields";
import type { PublicTourCard } from "@/features/tours/tours.schema";
import { moveContentItem } from "../website-content.schema";
import type {
  ContentBlock,
  ContentData,
  ContentKind,
  ContentSummary,
} from "../website-content.schema";

type SelectImage = (file: File) => void;

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u0111\u0110]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function ContentImageField({
  value,
  change,
  selectImage,
}: {
  value: string;
  change: (url: string) => void;
  selectImage?: SelectImage;
}) {
  const t = useTranslations("websiteContent.workspace");

  return (
    <div className="grid gap-2">
      <TourTextField label={t("image")} value={value} onChange={change} />
      {selectImage && (
        <label className="grid gap-1 text-sm">
          {t("upload")}
          <input
            className="w-full text-sm"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/svg+xml"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";

              if (file) {
                selectImage(file);
              }
            }}
          />
        </label>
      )}
    </div>
  );
}

function FeaturedTourField({
  tours,
  items,
  change,
  retry,
}: {
  tours?: PublicTourCard[];
  items: ContentBlock["items"];
  change: (items: ContentBlock["items"]) => void;
  retry?: () => void;
}) {
  const t = useTranslations("websiteContent.workspace");

  if (retry) {
    return (
      <div role="alert" className="grid gap-2 text-sm">
        {t("toursFailed")}
        <Button variant="outline" onClick={retry}>
          {t("retry")}
        </Button>
      </div>
    );
  }
  if (!tours) {
    return <p role="status">{t("loading")}</p>;
  }

  const selected = new Set(items.map(({ slug }) => slug));
  const labels = new Map(
    tours.map(({ slug, title }) => [slug, title.join(" ") || slug]),
  );
  const options = tours
    .filter(({ slug }) => !selected.has(slug))
    .map(({ slug }) => ({ value: slug, label: labels.get(slug) ?? slug }));
  const dragType = "application/x-featured-tour";

  return (
    <div className="grid min-w-0 gap-2 text-sm">
      <h3 className="font-medium">
        {t("featuredTours")} ({items.length}/{maxFeaturedTours})
      </h3>
      <p className="text-xs text-muted-foreground">{t("featuredHint")}</p>
      {items.map(({ slug }, index) => {
        const label = labels.get(slug);

        return (
          <div
            key={slug}
            className="grid gap-1 rounded-md border p-2"
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes(dragType)) {
                event.preventDefault();
              }
            }}
            onDrop={(event) => {
              event.preventDefault();
              const source = event.dataTransfer.getData(dragType);
              const from = items.findIndex((item) => item.slug === source);

              if (from >= 0 && from !== index) {
                change(moveContentItem(items, from, index));
              }
            }}
          >
            <div
              draggable
              className="flex cursor-grab items-center gap-1 wrap-anywhere"
              onDragStart={(event) => {
                event.dataTransfer.setData(dragType, slug);
                event.dataTransfer.effectAllowed = "move";
              }}
            >
              <GripVertical className="size-4 shrink-0 text-muted-foreground" />
              {label ?? slug}
            </div>
            {!label && (
              <p className="text-xs text-destructive">{t("missingTour")}</p>
            )}
            <div className="flex justify-end gap-1">
              <TooltipButton
                size="icon-xs"
                variant="ghost"
                aria-label={t("moveUp")}
                disabled={index === 0}
                onClick={() => change(moveContentItem(items, index, index - 1))}
              >
                <ArrowUp />
              </TooltipButton>
              <TooltipButton
                size="icon-xs"
                variant="ghost"
                aria-label={t("moveDown")}
                disabled={index === items.length - 1}
                onClick={() => change(moveContentItem(items, index, index + 1))}
              >
                <ArrowDown />
              </TooltipButton>
              <TooltipButton
                size="icon-xs"
                variant="ghost"
                aria-label={t("remove")}
                onClick={() =>
                  change(items.filter((item) => item.slug !== slug))
                }
              >
                <X />
              </TooltipButton>
            </div>
          </div>
        );
      })}
      {items.length < maxFeaturedTours && (
        <FormCombobox
          name="featuredTour"
          label={t("addTour")}
          options={options}
          selection={{
            value: "",
            onChange: (slug) => {
              if (
                slug &&
                !selected.has(slug) &&
                items.length < maxFeaturedTours
              ) {
                change([...items, { slug }]);
              }
            },
            onBlur: () => undefined,
            invalid: false,
          }}
        />
      )}
    </div>
  );
}

export function WebsiteContentProperties({
  page,
  kind,
  block,
  tours,
  retryTours,
  links,
  options,
  changePage,
  changeBlock,
  uploadImage,
}: {
  page: ContentData;
  kind: ContentKind;
  block?: ContentBlock;
  tours?: PublicTourCard[];
  retryTours?: () => void;
  links: Record<string, string>;
  options: Pick<ContentSummary, "id" | "title">[];
  changePage: (page: ContentData) => void;
  changeBlock: (id: string, patch: Partial<ContentBlock>) => void;
  uploadImage?: (file: File, blockId: string, itemIndex?: number) => void;
}) {
  const t = useTranslations("websiteContent.workspace");

  if (!block) {
    return (
      <>
        <TourTextField
          label={t("title")}
          value={page.title}
          onChange={(title) =>
            changePage({
              ...page,
              title,
              slug:
                kind === "page" &&
                (!page.slug || page.slug === slugify(page.title))
                  ? slugify(title)
                  : page.slug,
            })
          }
        />
        {kind === "page" && (
          <TourTextField
            label={t("slug")}
            value={page.slug}
            onChange={(slug) => changePage({ ...page, slug })}
          />
        )}
        <TourTextField
          label={t("description")}
          value={page.description}
          multiline
          onChange={(description) => changePage({ ...page, description })}
        />
      </>
    );
  }

  const { id, fields, items, links: blockLinks } = block;
  const newItem: Record<string, string> =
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
        };

  function changeItem(index: number, key: string, value: string) {
    changeBlock(id, {
      items: items.map((item, position) =>
        index === position ? { ...item, [key]: value } : item,
      ),
    });
  }

  function changeLink(
    index: number,
    patch: Partial<ContentBlock["links"][number]>,
  ) {
    changeBlock(id, {
      links: blockLinks.map((link, position) =>
        index === position ? { ...link, ...patch } : link,
      ),
    });
  }

  return (
    <>
      {block.type === "featured-retreats" && (
        <FeaturedTourField
          tours={tours}
          items={items}
          change={(items) => changeBlock(id, { items })}
          retry={retryTours}
        />
      )}
      <TourTextField
        label={t("title")}
        value={block.title}
        onChange={(title) => changeBlock(id, { title })}
      />
      <TourTextField
        label={t("text")}
        value={block.text}
        multiline
        onChange={(text) => changeBlock(id, { text })}
      />
      <ContentImageField
        value={block.image}
        change={(image) => changeBlock(id, { image })}
        selectImage={uploadImage && ((file) => uploadImage(file, id))}
      />
      {Object.entries(fields).map(([key, value]) => (
        <TourTextField
          key={key}
          label={key}
          value={value}
          multiline
          onChange={(next) =>
            changeBlock(id, { fields: { ...fields, [key]: next } })
          }
        />
      ))}
      {((items.length > 0 && block.type !== "featured-retreats") ||
        block.type === "gallery" ||
        block.type === "experience-cards") && (
        <div className="grid gap-2">
          <h3 className="font-medium">{t("items")}</h3>
          {items.map((item, index) => (
            <div key={index} className="grid gap-2 rounded-md border p-3">
              {Object.entries(item).map(([key, value]) =>
                key === "image" ? (
                  <ContentImageField
                    key={key}
                    value={value}
                    change={(next) => changeItem(index, key, next)}
                    selectImage={
                      uploadImage && ((file) => uploadImage(file, id, index))
                    }
                  />
                ) : (
                  <TourTextField
                    key={key}
                    label={key}
                    value={value}
                    multiline
                    onChange={(next) => changeItem(index, key, next)}
                  />
                ),
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  changeBlock(id, {
                    items: items.filter((_, position) => position !== index),
                  })
                }
              >
                {t("remove")}
              </Button>
            </div>
          ))}
          {(block.type === "gallery" || block.type === "experience-cards") && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => changeBlock(id, { items: [...items, newItem] })}
            >
              {t("addItem")}
            </Button>
          )}
        </div>
      )}
      <div className="grid gap-2">
        <h3 className="font-medium">{t("links")}</h3>
        {blockLinks.map((link, index) => (
          <div key={index} className="grid gap-2 rounded-md border p-3">
            <TourTextField
              label={t("label")}
              value={link.label}
              onChange={(label) => changeLink(index, { label })}
            />
            <label className="grid gap-1 text-sm">
              {t("target")}
              <select
                className="h-9 min-w-0 rounded-md border bg-background px-2"
                value={link.pageId}
                onChange={(event) => {
                  const pageId = event.currentTarget.value;

                  changeLink(index, { pageId, href: pageId ? "" : link.href });
                }}
              >
                <option value="">{t("external")}</option>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title}
                  </option>
                ))}
                {link.pageId &&
                  !options.some((option) => option.id === link.pageId) && (
                    <option value={link.pageId}>{link.pageId}</option>
                  )}
              </select>
            </label>
            {link.pageId ? (
              !links[link.pageId] && (
                <p className="text-sm text-destructive">{t("missingLink")}</p>
              )
            ) : (
              <TourTextField
                label={t("external")}
                value={link.href}
                onChange={(href) => changeLink(index, { href })}
              />
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                changeBlock(id, {
                  links: blockLinks.filter((_, position) => position !== index),
                })
              }
            >
              {t("remove")}
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            changeBlock(id, {
              links: [...blockLinks, { label: "", href: "", pageId: "" }],
            })
          }
        >
          {t("addLink")}
        </Button>
      </div>
    </>
  );
}
