"use client";

import { useDiscardDialog } from "@/components/shared/use-discard-dialog";
import { TooltipButton } from "@/components/shared/tooltip-button";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Image as Photo,
  Images,
  Layers,
  List,
  MapPin,
  PanelTop,
  Plus,
  SlidersHorizontal,
  Trash2,
  Type,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  repeatableBlockKinds,
  type TourBlock,
  type TourLayout,
} from "../tours.schema";
import { cn } from "@/lib/utils";

export function TourOutline({
  layout,
  selected,
  select,
  inspect,
  add,
  move,
  duplicate,
  toggle,
  remove,
}: {
  layout: TourLayout;
  selected: string;
  select: (id: string) => void;
  inspect: (id: string) => void;
  add: () => void;
  move: (from: number, to: number) => void;
  duplicate: (block: TourBlock) => void;
  toggle: (id: string) => void;
  remove: (id: string) => void;
}) {
  const { request, dialog } = useDiscardDialog();
  const dashboard = useTranslations("dashboard");
  const t = useTranslations("tourManagement");
  const blocks = layout.blocks;
  const current = blocks.find((block) => block.id === selected);
  const index = blocks.findIndex((block) => block.id === selected);
  const repeatable = repeatableBlockKinds.some(
    (kind) => kind === current?.kind,
  );
  const icons = {
    intro: PanelTop,
    summary: MapPin,
    related: Layers,
    text: Type,
    image: Photo,
    gallery: Images,
    "image-text": Columns2,
    itinerary: CalendarDays,
  };
  const rows = [
    { id: "intro", kind: "intro", title: "", hidden: false },
    ...blocks,
    { id: "summary", kind: "summary", title: "", hidden: false },
    { id: "related", kind: "related", title: "", hidden: layout.relatedHidden },
  ];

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
        {rows.map((row, position) => {
          const rowIndex = position - 1;
          const movable = rowIndex >= 0 && rowIndex < blocks.length;
          const Icon = Object.hasOwn(icons, row.kind)
            ? icons[row.kind as keyof typeof icons]
            : List;
          const label = row.title || t(`sections.${row.kind}`);

          return (
            <div
              key={row.id}
              className={cn(
                "flex items-center gap-1 rounded-md px-1 hover:bg-muted",
                selected === row.id && "bg-accent text-accent-foreground",
              )}
              onDragOver={(event) => {
                if (
                  movable &&
                  event.dataTransfer.types.includes("application/x-tour-block")
                ) {
                  event.preventDefault();
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                const source = blocks.findIndex(
                  (block) =>
                    block.id ===
                    event.dataTransfer.getData("application/x-tour-block"),
                );

                if (source >= 0 && movable) {
                  move(source, rowIndex);
                }
              }}
            >
              <span
                draggable={movable}
                className={cn(
                  "inline-flex w-3 shrink-0",
                  movable && "cursor-grab",
                )}
                onDragStart={(event) => {
                  event.dataTransfer.setData(
                    "application/x-tour-block",
                    row.id,
                  );
                  event.dataTransfer.effectAllowed = "move";
                }}
              >
                {movable && (
                  <GripVertical className="size-3 text-muted-foreground" />
                )}
              </span>
              <button
                type="button"
                aria-pressed={selected === row.id}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 py-2 text-left text-sm",
                  row.hidden && "text-muted-foreground",
                )}
                onClick={() => select(row.id)}
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{label}</span>
                {row.hidden && (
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
          disabled={blocks.length >= 40}
          onClick={add}
        >
          <Plus />
          {t("workspace.addBlock")}
        </Button>
      </div>
      <div className="grid gap-2 border-t p-3">
        <Button size="sm" variant="outline" onClick={() => inspect(selected)}>
          <SlidersHorizontal />
          {t("workspace.properties")}
        </Button>
        {(current || selected === "related") && (
          <div className="flex justify-center gap-1">
            {current && (
              <>
                <TooltipButton
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("moveUp")}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp />
                </TooltipButton>
                <TooltipButton
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("moveDown")}
                  disabled={index === blocks.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown />
                </TooltipButton>
                {repeatable && (
                  <TooltipButton
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t("workspace.duplicate")}
                    disabled={blocks.length >= 40}
                    onClick={() => duplicate(current)}
                  >
                    <Copy />
                  </TooltipButton>
                )}
              </>
            )}
            <TooltipButton
              size="icon-sm"
              variant="ghost"
              aria-label={t(
                (current?.hidden ?? layout.relatedHidden)
                  ? "workspace.show"
                  : "workspace.hide",
              )}
              onClick={() => toggle(selected)}
            >
              {(current?.hidden ?? layout.relatedHidden) ? <Eye /> : <EyeOff />}
            </TooltipButton>
            {current && (
              <TooltipButton
                size="icon-sm"
                variant="ghost"
                aria-label={t("remove")}
                onClick={() =>
                  request(() => remove(selected), {
                    title: dashboard("deleteBlockTitle"),
                    description: dashboard("deleteBlockDescription"),
                    cancelLabel: dashboard("cancelEdit"),
                    confirmLabel: t("remove"),
                  })
                }
              >
                <Trash2 />
              </TooltipButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
