import { PublicContentText } from "@/features/public-site/components/public-content-text";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { PublicButton } from "@/features/public-site/components/public-button";
import { RetreatCard } from "@/features/public-site/components/retreat-card";
import type { PublicTourCard } from "@/features/tours/tours.schema";

export const maxFeaturedTours = 3;

function featuredTours(items: PublicTourCard[], selected: string[]) {
  const remaining = new Map(items.map((tour) => [tour.slug, tour]));
  const featured: PublicTourCard[] = [];

  for (const slug of selected) {
    const tour = remaining.get(slug);

    if (tour) {
      featured.push(tour);
      remaining.delete(slug);
    }
  }

  return [...featured, ...remaining.values()].slice(0, maxFeaturedTours);
}

export function FeaturedRetreats({
  items,
  selected = [],
  related = false,
  preview = false,
  titleAction,
}: {
  items: PublicTourCard[];
  selected?: string[];
  related?: boolean;
  preview?: boolean;
  titleAction?: ReactNode;
}) {
  const t = useTranslations("publicSite");
  const tours = related ? items : featuredTours(items, selected);

  return (
    <>
      <section id="retreats" className="featured-section padding-global">
        <div className="container">
          <div className="head">
            <div className="row align-end mobile-column">
              <div className="column column-6">
                <div className="head__description mobile-margin-bottom-16">
                  <h2 data-animation="featured-head" className="h2 mobile-h3">
                    <PublicContentText field="title">
                      {related
                        ? t("featured.related")
                        : t.rich("featured.headline", {
                            emphasis: (chunks) => (
                              <span className="mobile-fw">{chunks}</span>
                            ),
                          })}
                    </PublicContentText>
                    {titleAction}
                  </h2>
                </div>
              </div>
              <div className="column column-6">
                <div className="featured-section__head">
                  <div
                    data-animation="featured-head-description"
                    className="body-md color-white-60 mobile-no-br"
                  >
                    <PublicContentText field="text">
                      {t.rich("featured.description", { br: () => <br /> })}
                    </PublicContentText>
                  </div>
                  <PublicButton
                    href={preview ? undefined : "/retreats"}
                    disabled={preview}
                    type="button"
                    variant="secondary"
                  >
                    {t("featured.seeAll")}
                  </PublicButton>
                </div>
              </div>
            </div>
          </div>
          <div className="featured">
            <div className="featured__items">
              {tours.map((retreat) => (
                <RetreatCard
                  key={retreat.slug}
                  retreat={retreat}
                  preview={preview}
                />
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
