import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Link } from "@/i18n/navigation";
import type { TourPreview } from "@/features/tours/tour-sections";
import type { TourPage } from "@/features/tours/tours.schema";
import { PublicGallery } from "./public-gallery";
import { PublicImage } from "./public-image";
import { TourCanvasPhoto, TourCanvasText } from "./tour-canvas-controls";

export function RetreatIntro({
  page,
  hero,
  preview,
  titleAction,
}: {
  page: TourPage;
  hero: "mosaic" | "wide";
  preview?: TourPreview;
  titleAction?: ReactNode;
}) {
  const t = useTranslations("publicSite");
  const title = page.title.trim() || t("untitledTour");
  const previewTitle = t("editTourTitle");
  const gallery = page.images.length
    ? page.images
    : page.coverImage
      ? [page.coverImage]
      : [];
  const replace = preview?.canUpload
    ? (index: number) =>
        preview.replaceImage("intro", page.images.length ? index : -1)
    : undefined;

  return (
    <div className="retreat-page-intro padding-global">
      <div className="container">
        <div className="retreat-page-intro__in">
          <div className="retreat-page-intro__head">
            <Breadcrumb>
              <BreadcrumbList className="flex-nowrap">
                <BreadcrumbItem>
                  {preview ? (
                    t("home")
                  ) : (
                    <BreadcrumbLink render={<Link href="/" />}>
                      {t("home")}
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage className="truncate">{title}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <h1 className="h2 line-height-100">
              {preview ? (
                <TourCanvasText
                  label={previewTitle}
                  value={page.title}
                  placeholder={t("untitledTour")}
                  onChange={(title) => preview.change({ ...page, title })}
                />
              ) : (
                title
              )}
              {titleAction}
            </h1>
          </div>
          {hero === "wide" && gallery[0] ? (
            <div className="retreat-hero-wide">
              <TourCanvasPhoto onReplace={replace && (() => replace(0))}>
                <PublicImage
                  src={gallery[0]}
                  alt={t("retreatPhoto", { number: 1 })}
                  loading="eager"
                />
              </TourCanvasPhoto>
            </div>
          ) : (
            <PublicGallery images={gallery} onReplace={replace} />
          )}
          {preview?.canUpload &&
            (!gallery.length ||
              (hero === "mosaic" && page.images.length < 4)) && (
              <TourCanvasPhoto
                onReplace={() =>
                  preview.replaceImage("intro", page.images.length)
                }
              />
            )}
        </div>
      </div>
    </div>
  );
}
