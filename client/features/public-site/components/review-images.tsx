"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { usePublicPortalContainer } from "./public-experience";
import { PublicImage } from "./public-image";

export function ReviewImages({
  images,
  onRemove,
}: {
  images: { url: string }[];
  onRemove?: (index: number) => void;
}) {
  const t = useTranslations("publicSite");
  const review = useTranslations("customerBookings.review");
  const portalContainer = usePublicPortalContainer();

  if (!images?.length) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-3">
      {images.map(({ url }, index) => {
        const label = t("showPhoto", { number: index + 1 });

        return (
          <div key={url} className="relative">
            <Dialog>
              <DialogTrigger
                type="button"
                className="block size-20 cursor-zoom-in overflow-hidden rounded-lg border sm:size-24"
                aria-label={label}
              >
                <PublicImage
                  src={url}
                  alt=""
                  className="size-full object-cover"
                  sizes="96px"
                />
              </DialogTrigger>
              <DialogContent
                portalContainer={portalContainer}
                className="gap-2 sm:max-w-4xl"
                showCloseButton={false}
              >
                <div className="flex items-center justify-between">
                  <DialogTitle>
                    {t("retreatPhoto", { number: index + 1 })}
                  </DialogTitle>
                  <DialogClose
                    className="grid size-9 place-items-center rounded-full hover:bg-muted"
                    aria-label={t("tourReviews.closePhoto")}
                  >
                    <X className="size-5" />
                  </DialogClose>
                </div>
                <PublicImage
                  src={url}
                  alt={t("retreatPhoto", { number: index + 1 })}
                  className="max-h-[75dvh] w-full rounded-md object-contain"
                />
              </DialogContent>
            </Dialog>
            {onRemove && (
              <button
                type="button"
                className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-background/90 text-foreground shadow"
                aria-label={review("removeImage", { number: index + 1 })}
                onClick={() => onRemove(index)}
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
