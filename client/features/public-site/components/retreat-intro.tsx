import { Fragment } from "react";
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
import type { TourPage } from "@/features/tours/tours.schema";
import { PublicGallery } from "./public-gallery";

export function RetreatIntro({
  page,
  preview,
}: {
  page: TourPage;
  preview: boolean;
}) {
  const t = useTranslations("publicSite");
  const headline = page.headline.some((line) => line.trim())
    ? page.headline
    : [page.title || t("untitledTour")];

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
                  <BreadcrumbPage className="truncate">
                    {headline.join(" ")}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <h1 className="h2 mobile-no-br line-height-100">
              {headline.map((line, index) => (
                <Fragment key={index}>
                  {index > 0 && <br />}
                  {line}
                </Fragment>
              ))}
            </h1>
          </div>
          <PublicGallery images={page.images} />
        </div>
      </div>
    </div>
  );
}
