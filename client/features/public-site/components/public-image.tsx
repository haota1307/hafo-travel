import Image, { type ImageProps } from "next/image";
import { useLocale } from "next-intl";
import type { TourImage } from "@/features/tours/tours.schema";
import { imageAssets, photoAssetsBySource } from "../data/image-assets";

type PublicImageProps = Omit<ImageProps, "width" | "height" | "src"> & {
  src: string | TourImage;
  decorative?: boolean;
};

export function PublicImage({
  src,
  alt,
  decorative = false,
  sizes = "(max-width: 479px) 100vw, (max-width: 991px) 70vw, 55vw",
  style,
  ...props
}: PublicImageProps) {
  const locale = useLocale();
  const source = typeof src === "string" ? src : src.asset;
  const dimensions = source ? imageAssets[source] : undefined;
  const photo = source ? photoAssetsBySource[source] : undefined;
  const remote = typeof src === "string" ? undefined : src;

  if (!source || !dimensions) {
    if (typeof src === "string") {
      return (
        <Image
          {...props}
          src={src}
          width={1600}
          height={900}
          alt={decorative ? "" : alt}
          sizes={sizes}
          style={style}
          unoptimized
        />
      );
    }
    if (!remote?.url || !remote.width || !remote.height) {
      return null;
    }

    return (
      <Image
        {...props}
        src={remote.url}
        width={remote.width}
        height={remote.height}
        alt={decorative ? "" : alt}
        sizes={sizes}
        style={style}
        unoptimized
      />
    );
  }

  return (
    <Image
      src={source}
      alt={
        decorative ? "" : alt || photo?.alt[locale === "vi" ? "vi" : "en"] || ""
      }
      {...dimensions}
      sizes={sizes}
      style={{ objectPosition: photo?.focalPoint, ...style }}
      {...props}
    />
  );
}
