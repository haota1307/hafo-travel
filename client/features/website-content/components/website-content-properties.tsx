"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { TourTextField } from "@/features/tours/components/tour-editor-fields";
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

export function WebsiteContentProperties({
  page,
  kind,
  block,
  links,
  options,
  changePage,
  changeBlock,
  uploadImage,
}: {
  page: ContentData;
  kind: ContentKind;
  block?: ContentBlock;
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
      {(items.length > 0 ||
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
