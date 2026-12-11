"use client";

import { useState, type ReactNode } from "react";
import { ImagePlus, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { PublicContentTextContext } from "@/features/public-site/components/public-content-text";
import { TourCanvasText } from "@/features/public-site/components/tour-canvas-controls";
import type { ContentBlock } from "../website-content.schema";

export type WebsiteContentEditing = {
  selected?: string;
  disabled: boolean;
  select: (id: string) => void;
  update: (id: string, patch: Partial<ContentBlock>) => void;
  replaceImage?: (id: string) => void;
  inspect: (id: string) => void;
};

export function WebsiteContentCanvasBlock({
  block,
  editing,
  children,
}: {
  block: ContentBlock;
  editing?: WebsiteContentEditing;
  children: ReactNode;
}) {
  if (!editing) {
    return children;
  }

  return (
    <CanvasBlockEditing block={block} editing={editing}>
      {children}
    </CanvasBlockEditing>
  );
}

function CanvasBlockEditing({
  block,
  editing,
  children,
}: {
  block: ContentBlock;
  editing: WebsiteContentEditing;
  children: ReactNode;
}) {
  const t = useTranslations("websiteContent");

  return (
    <PublicContentTextContext.Provider
      value={(field, content) =>
        editing.disabled ? (
          content
        ) : (
          <CanvasTextEditing field={field} block={block} editing={editing}>
            {content}
          </CanvasTextEditing>
        )
      }
    >
      <div
        data-content-block={block.id}
        data-selected={editing.selected === block.id || undefined}
        className="relative outline-offset-[-2px] focus-within:outline focus-within:outline-2 focus-within:outline-primary data-[selected=true]:outline data-[selected=true]:outline-2 data-[selected=true]:outline-primary"
        onClick={() => editing.select(block.id)}
        onFocus={() => editing.select(block.id)}
      >
        <div className="absolute right-3 top-3 z-50 flex gap-1">
          {!block.hidden &&
            (block.image ||
              block.type === "image-text" ||
              block.type === "image" ||
              [
                "home-hero",
                "home-about",
                "home-combine",
                "contact-form",
              ].includes(block.type)) &&
            editing.replaceImage &&
            !editing.disabled && (
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={t("canvasReplaceImage")}
                onClick={() => editing.replaceImage?.(block.id)}
              >
                <ImagePlus />
              </Button>
            )}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={t("canvasInspect")}
            onClick={() => editing.inspect(block.id)}
          >
            <Pencil />
          </Button>
        </div>
        {block.hidden ? (
          <div className="border border-dashed p-6 text-sm text-muted-foreground">
            {t("canvasHidden", { title: block.title || block.type })}
          </div>
        ) : (
          children
        )}
      </div>
    </PublicContentTextContext.Provider>
  );
}

function CanvasTextEditing({
  field,
  block,
  editing,
  children,
}: {
  field: "title" | "text";
  block: ContentBlock;
  editing: WebsiteContentEditing;
  children: ReactNode;
}) {
  const t = useTranslations("websiteContent");
  const [active, setActive] = useState(false);
  const label = t(field === "title" ? "canvasTitle" : "canvasText");

  if (!active) {
    return (
      <button
        type="button"
        aria-label={label}
        className="w-full min-w-0 cursor-text rounded-sm [text-align:inherit] hover:outline hover:outline-1 focus-visible:outline-2"
        onClick={() => setActive(true)}
      >
        {block[field] ? children : label}
      </button>
    );
  }

  return (
    <span
      className="block"
      ref={(element) =>
        element?.querySelector<HTMLElement>("input, textarea")?.focus()
      }
      onBlur={() => setActive(false)}
    >
      <TourCanvasText
        value={block[field]}
        multiline={field === "text"}
        label={label}
        maxLength={field === "text" ? 32_000 : 1_000}
        onChange={(value) => editing.update(block.id, { [field]: value })}
      />
    </span>
  );
}
