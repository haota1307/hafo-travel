"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  NextIntlClientProvider,
  useTranslations,
  type AbstractIntlMessages,
} from "next-intl";
import {
  AlignLeft,
  CalendarDays,
  Columns2,
  Image as Photo,
  Images,
  Layers,
  Plus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetTitle } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import type { AgePolicy } from "@/features/catalogs/age-policies.schema";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { useUploadMedia } from "@/features/media/media.queries";
import { mediaUploadMaxBytes } from "@/features/media/media-file";
import { RetreatPage } from "@/features/public-site/pages/retreat-page";
import {
  getTourLayout,
  newTourBlock,
  repeatableBlockKinds,
  tourBodySections,
  type PublicTourCard,
  type TourPageContent,
  type AgePolicySource,
  type UpdateGuestAgeRules,
  type TourBlock,
  type TourImage,
  type TourLocale,
  type TourPage,
} from "../tours.schema";
import { TourBlockProperties } from "./tour-block-properties";
import { TourOutline } from "./tour-outline";
import { TourDevicePreview } from "./tour-device-preview";
import { TourGuestAgeRules } from "./tour-guest-age-rules";
import { TourDestinationField } from "./tour-destination-field";
import type { TourReader } from "../tours.queries";

type InsertPoint = { anchor?: string; afterDay?: number };

export function TourCanvas({
  reader,
  tour,
  locale,
  messages,
  relatedOptions,
  permissions,
  change,
  onBusy,
  agePolicySource,
  currentAgePolicy,
  onSaveGuestAgeRules,
  savingGuestAgeRules,
  busy,
  preview,
  mobilePreview,
  selected,
  select,
  inspecting,
  inspect,
  structure,
  setStructure,
}: {
  tour: TourPageContent;
  reader: TourReader;
  locale: TourLocale;
  messages: AbstractIntlMessages;
  relatedOptions: PublicTourCard[];
  permissions: string[];
  change: (page: TourPage) => void;
  onBusy: (value: boolean) => void;
  agePolicySource?: AgePolicySource;
  currentAgePolicy?: AgePolicy;
  onSaveGuestAgeRules?: (rules: UpdateGuestAgeRules) => void;
  savingGuestAgeRules: boolean;
  busy: boolean;
  preview: boolean;
  mobilePreview: boolean;
  selected: string;
  select: (id: string) => void;
  inspecting: boolean;
  inspect: (open: boolean) => void;
  structure: boolean;
  setStructure: (open: boolean) => void;
}) {
  const t = useTranslations("tourManagement");
  const isMobile = useIsMobile();
  const canUpload = permissions.includes("media.upload");
  const [insertPoint, setInsertPoint] = useState<InsertPoint>();
  const canvas = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const target = useRef<{ id: string; index: number } | null>(null);
  const upload = useUploadMedia();
  const page = tour.page;
  const layout = getTourLayout(page);
  const blocks = layout.blocks;
  const active = blocks.find((block) => block.id === selected);
  const selection =
    active || ["intro", "summary", "related"].includes(selected)
      ? selected
      : "intro";
  const related = page.relatedSlugs.flatMap(
    (slug) => relatedOptions.find((item) => item.slug === slug) ?? [],
  );
  const blockIcons = {
    text: AlignLeft,
    image: Photo,
    gallery: Images,
    "image-text": Columns2,
    itinerary: CalendarDays,
  };

  function navigate(id: string) {
    select(id);
    setStructure(false);
    requestAnimationFrame(() => {
      canvas.current
        ?.querySelector<HTMLElement>(`[data-tour-section="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ block: "center" });
    });
  }

  function openInspector(id: string) {
    select(id);
    inspect(true);
    setStructure(false);
    setInsertPoint(undefined);
  }

  function insert(index: number, afterDay?: number) {
    if (blocks.length + (afterDay === undefined ? 1 : 2) > 40) {
      toast.add({ type: "error", title: t("workspace.blockLimit") });

      return;
    }

    setInsertPoint({ anchor: blocks[index]?.id, afterDay });
    inspect(false);
    setStructure(false);
  }

  function add(kind: TourBlock["kind"]) {
    if (!insertPoint) {
      return;
    }

    const { anchor, afterDay } = insertPoint;
    const index = anchor
      ? blocks.findIndex((item) => item.id === anchor)
      : blocks.length;

    if (index < 0 || blocks.length + (afterDay === undefined ? 1 : 2) > 40) {
      setInsertPoint(undefined);

      return;
    }

    const block = newTourBlock(kind);
    const next = blocks.slice();
    let nextPage = page;

    if (afterDay === undefined) {
      next.splice(index, 0, block);
    } else {
      const original = next[index];
      const days =
        original.kind === "full-program" ? page.itinerary : original.days;

      if (afterDay >= days.length - 1) {
        setInsertPoint(undefined);

        return;
      }

      const first = days.slice(0, afterDay + 1);
      const tail = {
        ...newTourBlock("itinerary"),
        days: days.slice(afterDay + 1),
      };

      if (original.kind === "full-program") {
        nextPage = { ...page, itinerary: first };
      } else {
        next[index] = { ...original, days: first };
      }

      next.splice(index + 1, 0, block, tail);
    }

    change({ ...nextPage, layout: { ...layout, blocks: next } });
    setInsertPoint(undefined);
    navigate(block.id);
    inspect(kind !== "text");
  }

  function move(from: number, to: number) {
    if (!blocks[from] || !blocks[to] || from === to) {
      return;
    }

    const next = blocks.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    change({ ...page, layout: { ...layout, blocks: next } });
    navigate(blocks[from].id);
  }

  function duplicate(block: TourBlock) {
    if (blocks.length >= 40) {
      return;
    }

    const copy = { ...structuredClone(block), id: crypto.randomUUID() };
    const next = blocks.slice();
    next.splice(next.indexOf(block) + 1, 0, copy);
    change({ ...page, layout: { ...layout, blocks: next } });
    navigate(copy.id);
  }

  function toggle(id: string) {
    const next =
      id === "related"
        ? { ...layout, relatedHidden: !layout.relatedHidden }
        : {
            ...layout,
            blocks: blocks.map((block) =>
              block.id === id ? { ...block, hidden: !block.hidden } : block,
            ),
          };
    change({ ...page, layout: next });
  }

  function remove(id: string) {
    const cleared: Record<
      (typeof tourBodySections)[number],
      Partial<TourPage>
    > = {
      about: { about: [] },
      included: { included: [] },
      special: { special: [] },
      "full-program": { program: undefined, itinerary: [] },
      "daily-schedule": { schedule: [], scheduleDescription: [] },
      food: { food: undefined },
      team: { team: [] },
      location: { meeting: undefined },
      excluded: { excluded: [] },
    };
    const section = tourBodySections.find((kind) => kind === id);

    change({
      ...page,
      ...(section && cleared[section]),
      layout: { ...layout, blocks: blocks.filter((block) => block.id !== id) },
    });
    navigate("intro");
    inspect(false);
  }

  function replaceImage(id: string, index: number) {
    if (!canUpload || busy) {
      return;
    }

    target.current = { id, index };
    fileInput.current?.click();
  }

  async function chooseImage(file: File) {
    const dest = target.current;

    if (!dest || !canUpload || busy) {
      return;
    }
    if (
      file.size > mediaUploadMaxBytes ||
      !["image/jpeg", "image/png", "image/webp", "image/svg+xml"].includes(
        file.type,
      )
    ) {
      toast.add({ type: "error", title: t("uploadFailed") });

      return;
    }

    onBusy(true);

    try {
      const image = await upload.mutateAsync(file);
      const { id, index } = dest;
      const replace = (items: TourImage[]) => {
        const next = items.slice();
        next[Math.min(Math.max(0, index), next.length)] = image;

        return next;
      };
      let next: TourPage;

      switch (id) {
        case "intro":
          next =
            index === -1
              ? { ...page, coverImage: image }
              : { ...page, images: replace(page.images) };
          break;
        case "food":
          next = {
            ...page,
            food: {
              description: [],
              meals: [],
              diets: [],
              ...page.food,
              images: replace(page.food?.images ?? []),
            },
          };
          break;
        case "team":
          next = {
            ...page,
            team: page.team.map((member, position) =>
              position === index ? { ...member, image } : member,
            ),
          };
          break;
        case "location":
          next = {
            ...page,
            meeting: { address: [], description: [], ...page.meeting, image },
          };
          break;
        default:
          next = {
            ...page,
            layout: {
              ...layout,
              blocks: blocks.map((block) =>
                block.id === id
                  ? { ...block, images: replace(block.images) }
                  : block,
              ),
            },
          };
      }

      change(next);
    } catch {
      toast.add({ type: "error", title: t("uploadFailed") });
    } finally {
      onBusy(false);
    }
  }

  const actions = {
    selected: selection,
    select,
    inspect: openInspector,
    insert,
    change,
    replaceImage,
    canUpload,
  };
  const content = (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <RetreatPage
        tour={tour}
        related={related}
        preview={preview ? undefined : actions}
        canSubmitInquiry={false}
      />
    </NextIntlClientProvider>
  );

  if (preview) {
    return (
      <TourDevicePreview
        key={locale}
        mobile={mobilePreview}
        title={t("workspace.preview")}
        locale={locale}
      >
        {content}
      </TourDevicePreview>
    );
  }

  const outline = (
    <TourOutline
      layout={layout}
      selected={selection}
      select={navigate}
      inspect={openInspector}
      add={() => insert(blocks.length)}
      move={move}
      duplicate={duplicate}
      toggle={toggle}
      remove={remove}
    />
  );
  const available = tourBodySections.filter(
    (kind) => !blocks.some((block) => block.kind === kind),
  );
  const panelTitle = insertPoint
    ? t("workspace.addBlock")
    : active?.title || t(`sections.${active?.kind ?? selection}`);
  const close = () => {
    inspect(false);
    setInsertPoint(undefined);
  };
  let panel: ReactNode;

  if (insertPoint) {
    panel = (
      <div className="grid gap-1">
        {[...repeatableBlockKinds, ...available].map((kind) => {
          const Icon = Object.hasOwn(blockIcons, kind)
            ? blockIcons[kind as keyof typeof blockIcons]
            : Layers;

          return (
            <Button
              key={kind}
              variant="ghost"
              className="justify-start"
              onClick={() => add(kind)}
            >
              <Icon />
              {t(`sections.${kind}`)}
              <Plus className="ms-auto" />
            </Button>
          );
        })}
      </div>
    );
  } else if (inspecting) {
    panel = (
      <div className="grid gap-5" key={selection}>
        {selection === "summary" && (
          <TourGuestAgeRules
            key={JSON.stringify([tour.guestAgeRules, agePolicySource])}
            reader={reader}
            permissions={permissions}
            source={agePolicySource}
            currentAgePolicy={currentAgePolicy}
            rules={tour.guestAgeRules}
            onSave={onSaveGuestAgeRules}
            pending={savingGuestAgeRules}
          />
        )}
        {selection === "summary" && (
          <TourDestinationField
            reader={reader}
            permissions={permissions}
            value={page.destinationIds}
            onChange={(destinationIds) => change({ ...page, destinationIds })}
          />
        )}
        <TourBlockProperties
          id={selection}
          page={page}
          change={change}
          canUpload={canUpload}
          onBusy={onBusy}
          relatedOptions={relatedOptions}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1" inert={busy || undefined}>
      {!isMobile && (
        <aside className="w-52 shrink-0 border-e bg-card xl:w-60">
          {outline}
        </aside>
      )}
      {isMobile && structure && (
        <DashboardSheet onClose={() => setStructure(false)}>
          <SheetTitle className="sr-only">{t("workspace.outline")}</SheetTitle>
          {outline}
        </DashboardSheet>
      )}
      <div
        ref={canvas}
        className="min-w-0 flex-1 overflow-auto overscroll-contain bg-muted p-2 sm:p-4"
      >
        <div className="tour-preview-frame overflow-clip rounded-lg border bg-card">
          <div className="public-site tour-preview">{content}</div>
        </div>
      </div>
      {panel &&
        (isMobile ? (
          <DashboardSheet pending={busy} onClose={close}>
            <SheetTitle className="border-b p-4 pe-12">{panelTitle}</SheetTitle>
            <fieldset disabled={busy} className="grid gap-3 p-4">
              {panel}
            </fieldset>
          </DashboardSheet>
        ) : (
          <aside className="flex w-64 shrink-0 flex-col border-s bg-card xl:w-80">
            <div className="flex items-center justify-between gap-2 border-b p-3">
              <h2 className="truncate font-semibold">{panelTitle}</h2>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={t("workspace.close")}
                onClick={close}
              >
                <X />
              </Button>
            </div>
            <div className="min-h-0 overflow-auto p-4">{panel}</div>
          </aside>
        ))}
      <input
        ref={fileInput}
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp,image/svg+xml"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";

          if (file) {
            void chooseImage(file);
          }
        }}
      />
    </div>
  );
}
