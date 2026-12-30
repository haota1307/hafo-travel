"use client";

import { useDiscardDialog } from "@/components/shared/use-discard-dialog";
import { TooltipButton } from "@/components/shared/tooltip-button";
import {
  ArrowDown,
  ArrowUp,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Image,
  Images,
  Layers,
  List,
  Plus,
  SlidersHorizontal,
  Trash2,
  Type,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { maxContentBlocks, type ContentBlock } from "../website-content.schema";

export const requiredContentBlockTypes = new Set([
  "featured-retreats",
  "experience-cards",
  "contact-form",
  "legal-contact",
]);

const blockTypes = [
  "text",
  "image",
  "image-text",
  "gallery",
  "legal-section",
  "home-hero",
  "home-categories",
  "home-about",
  "featured-retreats",
  "home-combine",
  "home-destinations",
  "home-how-it-works",
  "shared-experiences",
  "experiences-intro",
  "experience-cards",
  "experiences-values",
  "contact-form",
  "legal-intro",
  "legal-contact",
] as const;

const icons = {
  text: Type,
  image: Image,
  "image-text": Columns2,
  gallery: Images,
};

export function WebsiteContentOutline({
  blocks,
  selected,
  busy,
  select,
  inspect,
  add,
  move,
  duplicate,
  toggle,
  remove,
}: {
  blocks: ContentBlock[];
  selected?: string;
  busy: boolean;
  select: (id: string | undefined) => void;
  inspect: () => void;
  add: () => void;
  move: (from: number, to: number) => void;
  duplicate: (id: string) => void;
  toggle: (id: string) => void;
  remove: (id: string) => void;
}) {
  const { request, dialog } = useDiscardDialog();
  const dashboard = useTranslations("dashboard");
  const t = useTranslations("websiteContent");
  const current = blocks.find((block) => block.id === selected);
  const index = blocks.findIndex((block) => block.id === selected);
  const required = current && requiredContentBlockTypes.has(current.type);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {dialog}
      <div className="flex items-center gap-2 border-b px-4 py-4 font-semibold">
        <Layers className="size-4" />
        {t("workspace.outline")}
      </div>
      <div
        className="min-h-0 flex-1 overflow-auto p-2"
        role="group"
        aria-label={t("workspace.outline")}
      >
        <div
          className={cn(
            "flex items-center gap-1 rounded-md px-1 hover:bg-muted",
            selected === undefined && "bg-accent text-accent-foreground",
          )}
        >
          <span className="inline-flex w-3 shrink-0" />
          <button
            type="button"
            aria-pressed={selected === undefined}
            className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left text-sm"
            onClick={() => select(undefined)}
          >
            <FileText className="size-4 shrink-0" />
            <span className="truncate">{t("workspace.pageProperties")}</span>
          </button>
        </div>
        {blocks.map((block, rowIndex) => {
          const Icon = Object.hasOwn(icons, block.type)
            ? icons[block.type as keyof typeof icons]
            : List;
          const type = blockTypes.find((item) => item === block.type);
          const title = block.title
            .replace(/<[^>]*>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          const label = title || t(`blockTypes.${type ?? "unknown"}`);

          return (
            <div
              key={block.id}
              className={cn(
                "flex items-center gap-1 rounded-md px-1 hover:bg-muted",
                selected === block.id && "bg-accent text-accent-foreground",
              )}
              onDragOver={(event) => {
                if (
                  !busy &&
                  event.dataTransfer.types.includes(
                    "application/x-content-block",
                  )
                ) {
                  event.preventDefault();
                }
              }}
              onDrop={(event) => {
                if (busy) {
                  return;
                }

                event.preventDefault();
                const source = blocks.findIndex(
                  (item) =>
                    item.id ===
                    event.dataTransfer.getData("application/x-content-block"),
                );

                if (source >= 0 && source !== rowIndex) {
                  move(source, rowIndex);
                }
              }}
            >
              <span
                draggable={!busy}
                className={cn(
                  "inline-flex w-3 shrink-0",
                  !busy && "cursor-grab",
                )}
                onDragStart={(event) => {
                  event.dataTransfer.setData(
                    "application/x-content-block",
                    block.id,
                  );
                  event.dataTransfer.effectAllowed = "move";
                }}
              >
                <GripVertical className="size-3 text-muted-foreground" />
              </span>
              <button
                type="button"
                aria-pressed={selected === block.id}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 py-2 text-left text-sm",
                  block.hidden && "text-muted-foreground",
                )}
                onClick={() => select(block.id)}
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{label}</span>
                {block.hidden && (
                  <EyeOff
                    aria-label={t("workspace.hidden")}
                    className="ms-auto size-3.5 shrink-0"
                  />
                )}
              </button>
            </div>
          );
        })}
        <Button
          className="mt-3 w-full"
          size="sm"
          variant="outline"
          disabled={busy || blocks.length >= maxContentBlocks}
          onClick={add}
        >
          <Plus />
          {t("workspace.addBlock")}
        </Button>
      </div>
      <div className="grid gap-2 border-t p-3">
        <Button size="sm" variant="outline" onClick={inspect}>
          <SlidersHorizontal />
          {t("workspace.properties")}
        </Button>
        {current && (
          <>
            {required && (
              <p className="text-center text-xs text-muted-foreground">
                {t("workspace.required")}
              </p>
            )}
            <div className="flex justify-center gap-1">
              <TooltipButton
                size="icon-sm"
                variant="ghost"
                aria-label={t("workspace.moveUp")}
                disabled={busy || index === 0}
                onClick={() => move(index, index - 1)}
              >
                <ArrowUp />
              </TooltipButton>
              <TooltipButton
                size="icon-sm"
                variant="ghost"
                aria-label={t("workspace.moveDown")}
                disabled={busy || index === blocks.length - 1}
                onClick={() => move(index, index + 1)}
              >
                <ArrowDown />
              </TooltipButton>
              {!required && (
                <>
                  <TooltipButton
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t("workspace.duplicate")}
                    disabled={busy || blocks.length >= maxContentBlocks}
                    onClick={() => duplicate(current.id)}
                  >
                    <Copy />
                  </TooltipButton>
                  <TooltipButton
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t(
                      current.hidden ? "workspace.show" : "workspace.hide",
                    )}
                    disabled={busy}
                    onClick={() => toggle(current.id)}
                  >
                    {current.hidden ? <Eye /> : <EyeOff />}
                  </TooltipButton>
                  <TooltipButton
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t("workspace.remove")}
                    disabled={busy}
                    onClick={() =>
                      request(() => remove(current.id), {
                        title: dashboard("deleteBlockTitle"),
                        description: dashboard("deleteBlockDescription"),
                        cancelLabel: dashboard("cancelEdit"),
                        confirmLabel: t("workspace.remove"),
                      })
                    }
                  >
                    <Trash2 />
                  </TooltipButton>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
