import type { ReactNode } from "react";
import { ImagePlus, Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { TourPreview } from "@/features/tours/tour-sections";

export function TourCanvasAction({
  id,
  preview,
}: {
  id: string;
  preview?: TourPreview;
}) {
  const t = useTranslations("publicSite");

  if (!preview) {
    return null;
  }

  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      className="tour-preview-action"
      aria-label={t("editTourSection")}
      onClick={() => preview.inspect(id)}
    >
      <Pencil aria-hidden="true" />
    </Button>
  );
}

export function TourCanvasInsert({
  index,
  afterDay,
  preview,
}: {
  index: number;
  afterDay?: number;
  preview?: TourPreview;
}) {
  const t = useTranslations("publicSite");

  if (!preview) {
    return null;
  }

  return (
    <div
      className="tour-canvas-insert"
      data-between-days={afterDay !== undefined || undefined}
    >
      <Button
        type="button"
        size="icon-xs"
        variant="outline"
        aria-label={t("insertTourBlock")}
        onClick={() => preview.insert(index, afterDay)}
      >
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );
}

export function TourCanvasText({
  value,
  onChange,
  multiline = false,
  label,
  placeholder,
  maxLength = multiline ? 4000 : 256,
}: {
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  label?: string;
  placeholder?: string;
  maxLength?: number;
}) {
  const t = useTranslations("publicSite");
  const Tag = multiline ? "textarea" : "input";

  return (
    <Tag
      aria-label={label ?? t("editTourText")}
      className="tour-canvas-text"
      maxLength={maxLength}
      placeholder={placeholder}
      value={value}
      rows={multiline ? 1 : undefined}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  );
}

export function TourCanvasPhoto({
  children,
  onReplace,
}: {
  children?: ReactNode;
  onReplace?: () => void;
}) {
  const t = useTranslations("publicSite");

  if (!onReplace) {
    return children;
  }

  return (
    <button
      type="button"
      className="tour-canvas-photo"
      data-empty={!children || undefined}
      aria-label={t(children ? "replaceTourPhoto" : "addTourPhoto")}
      onClick={onReplace}
    >
      {children}
      <span className="tour-canvas-photo-action">
        <ImagePlus aria-hidden="true" />
        {!children && t("addTourPhoto")}
      </span>
    </button>
  );
}
