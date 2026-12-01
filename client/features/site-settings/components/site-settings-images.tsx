import { LoaderCircle, Upload } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldTitle } from "@/components/ui/field";
import type { MediaImage } from "@/features/media/media.schema";
import { publicSiteConfig } from "@/features/public-site/site.config";
import { cn } from "@/lib/utils";
import type { SiteSettingsImageField } from "../site-settings.schema";
import { getSiteSettingsImageAccept } from "../site-settings-ui";

const { brand } = publicSiteConfig;

const defaultImages = {
  logo: { url: brand.icon, width: 64, height: 64 },
  favicon: { url: brand.favicon, width: 28, height: 28 },
  sharingImage: { url: brand.openGraph, width: 1200, height: 630 },
};

export function SiteSettingsImage({
  name,
  siteName,
  image,
  canUpload,
  canRemove,
  disabled,
  uploading,
  onSelect,
  onRemove,
  onRetry,
}: {
  name: SiteSettingsImageField;
  siteName: string;
  image: MediaImage | null;
  canUpload: boolean;
  canRemove: boolean;
  disabled: boolean;
  uploading: boolean;
  onSelect: (file: File) => void;
  onRemove: () => void;
  onRetry?: () => void;
}) {
  const t = useTranslations("siteSettings.images");
  const fileInput = useRef<HTMLInputElement>(null);
  const labelId = useId();
  const { url, width, height } = image ?? defaultImages[name];

  return (
    <Field aria-labelledby={labelId} className="min-w-0 max-w-xs">
      <FieldTitle id={labelId}>{t(name)}</FieldTitle>
      <div
        className={cn(
          "flex items-center gap-2.5 overflow-hidden rounded-lg border bg-muted/30",
          name === "sharingImage"
            ? "aspect-[1200/630] justify-center"
            : "h-[4.5rem] px-4",
          name === "favicon" && "max-w-[5.5rem] justify-center",
        )}
      >
        <Image
          src={url}
          alt=""
          width={width}
          height={height}
          unoptimized={Boolean(image)}
          className={cn(
            "object-contain",
            name === "logo" && "h-10 w-auto max-w-[40%] shrink-0",
            name === "favicon" && "size-7",
            name === "sharingImage" && "size-full",
            name === "logo" && !image && "dark:brightness-0 dark:invert",
          )}
        />
        {name === "logo" && (
          <span className="min-w-0 truncate text-xl font-medium">
            {siteName}
          </span>
        )}
      </div>
      {(canUpload || (canRemove && image)) && (
        <div className="flex flex-wrap gap-2">
          {canUpload && (
            <>
              <input
                ref={fileInput}
                type="file"
                accept={getSiteSettingsImageAccept(name)}
                disabled={disabled}
                hidden
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";

                  if (file) {
                    onSelect(file);
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                aria-label={t("select", { image: t(name) })}
                onClick={() => fileInput.current?.click()}
              >
                {uploading ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" />
                ) : (
                  <Upload aria-hidden="true" />
                )}
                {t(uploading ? "uploading" : "upload")}
              </Button>
              {onRetry && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={onRetry}
                >
                  {t("retryConfirmation")}
                </Button>
              )}
            </>
          )}
          {canRemove && image && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={onRemove}
            >
              {t("restoreDefault")}
            </Button>
          )}
        </div>
      )}
    </Field>
  );
}
