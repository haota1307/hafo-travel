"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { TourImage } from "@/features/tours/tours.schema";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { PublicImage } from "./public-image";
import { TourCanvasPhoto } from "./tour-canvas-controls";

export function PublicGallery({
  images,
  onReplace,
}: {
  images: TourImage[];
  onReplace?: (index: number) => void;
}) {
  const t = useTranslations("publicSite");
  const [api, setApi] = useState<CarouselApi>();
  const subscribe = useCallback(
    (onChange: () => void) => {
      api?.on("select", onChange).on("reInit", onChange);

      return () => {
        api?.off("select", onChange).off("reInit", onChange);
      };
    },
    [api],
  );
  const active = useSyncExternalStore(
    subscribe,
    () => api?.selectedScrollSnap() ?? 0,
    () => 0,
  );

  if (!images.length) {
    return null;
  }

  return (
    <Carousel
      setApi={setApi}
      className="public-gallery"
      data-photos={images.length}
      aria-label={t("retreatPhotos")}
      opts={{
        loop: true,
        breakpoints: { "(min-width: 480px)": { active: false } },
      }}
    >
      <CarouselContent className="retreat-gallery-track ml-0">
        {images.map((src, index) => (
          <CarouselItem key={index} className="retreat-gallery-item pl-0">
            <TourCanvasPhoto onReplace={onReplace && (() => onReplace(index))}>
              <PublicImage
                src={src}
                alt={t("retreatPhoto", { number: index + 1 })}
                className="retreat-page-intro__photo"
                loading={index === 0 ? "eager" : "lazy"}
              />
            </TourCanvasPhoto>
          </CarouselItem>
        ))}
      </CarouselContent>
      <div className="public-gallery-dots" aria-label={t("choosePhoto")}>
        {images.map((_, index) => (
          <Button
            key={index}
            type="button"
            size="icon-xs"
            variant={active === index ? "default" : "outline"}
            className="rounded-full p-0"
            aria-label={t("showPhoto", { number: index + 1 })}
            aria-current={active === index ? "true" : undefined}
            disabled={!api}
            onClick={() =>
              api?.scrollTo(
                index,
                window.matchMedia("(prefers-reduced-motion: reduce)").matches,
              )
            }
          />
        ))}
      </div>
    </Carousel>
  );
}
