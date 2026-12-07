"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  getTourLayout,
  repeatableBlockKinds,
  type PublicTourCard,
  type TourBlock,
  type TourPage,
} from "../tours.schema";
import type { TourSection } from "../tour-sections";
import {
  TourImageList,
  TourItemList,
  TourTextField,
} from "./tour-editor-fields";
import { TourSectionEditor } from "./tour-section-editor";

export function TourBlockProperties({
  id,
  page,
  change,
  canUpload,
  onBusy,
  relatedOptions,
}: {
  id: string;
  page: TourPage;
  change: (page: TourPage) => void;
  canUpload: boolean;
  onBusy: (busy: boolean) => void;
  relatedOptions: PublicTourCard[];
}) {
  const t = useTranslations("tourManagement");
  const layout = getTourLayout(page);
  const block = layout.blocks.find((item) => item.id === id);
  const custom = repeatableBlockKinds.some((kind) => kind === block?.kind);

  function updateBlock(patch: Partial<TourBlock>) {
    change({
      ...page,
      layout: {
        ...layout,
        blocks: layout.blocks.map((item) =>
          item.id === id ? { ...item, ...patch } : item,
        ),
      },
    });
  }

  function update<K extends keyof TourPage>(key: K, value: TourPage[K]) {
    change({ ...page, [key]: value });
  }

  return (
    <div className="grid gap-5">
      {id === "intro" && (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">
            {t("workspace.layout")}
          </legend>
          <div className="flex gap-2">
            {(["mosaic", "wide"] as const).map((hero) => (
              <Button
                key={hero}
                size="sm"
                variant={layout.hero === hero ? "default" : "outline"}
                aria-pressed={layout.hero === hero}
                onClick={() => change({ ...page, layout: { ...layout, hero } })}
              >
                {t(`workspace.${hero}`)}
              </Button>
            ))}
          </div>
        </fieldset>
      )}
      {block && (
        <TourTextField
          label={t("workspace.blockTitle")}
          value={block.title}
          onChange={(title) => updateBlock({ title })}
        />
      )}
      {block?.kind === "image-text" && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">
            {t("workspace.layout")}
          </legend>
          <div className="flex gap-2">
            {(["left", "right"] as const).map((variant) => (
              <Button
                key={variant}
                size="sm"
                variant={block.variant === variant ? "default" : "outline"}
                aria-pressed={block.variant === variant}
                onClick={() => updateBlock({ variant })}
              >
                {t(`workspace.${variant}`)}
              </Button>
            ))}
          </div>
        </fieldset>
      )}
      {block && ["image", "gallery", "image-text"].includes(block.kind) && (
        <>
          <TourImageList
            label={t("image")}
            images={block.images}
            onChange={(images) => updateBlock({ images })}
            max={block.kind === "gallery" ? 12 : 1}
            canUpload={canUpload}
            onBusy={onBusy}
          />
          <TourTextField
            label={t("workspace.caption")}
            value={block.caption}
            onChange={(caption) => updateBlock({ caption })}
          />
        </>
      )}
      {block?.kind === "itinerary" && (
        <TourItemList
          label={t("itinerary")}
          items={block.days}
          max={365}
          addItem={{
            label: t("add.itineraryDay"),
            create: () => ({ title: "", description: "" }),
          }}
          onChange={(days) => updateBlock({ days })}
          render={(day, edit, index, actions) => (
            <>
              <TourTextField
                label={`${t("dayTitle")} ${index + 1}`}
                labelActions={actions}
                value={day.title}
                onChange={(title) => edit({ ...day, title })}
              />
              <TourTextField
                label={t("dayDescription")}
                multiline
                value={day.description}
                onChange={(description) => edit({ ...day, description })}
              />
            </>
          )}
        />
      )}
      {!custom && (
        <TourSectionEditor
          page={page}
          section={id as TourSection}
          update={update}
          canUpload={canUpload}
          onBusy={onBusy}
          relatedOptions={relatedOptions}
        />
      )}
    </div>
  );
}
