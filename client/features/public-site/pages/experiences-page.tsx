import { PublicContentText } from "@/features/public-site/components/public-content-text";
import { publicImages } from "@/features/public-site/data/image-assets";
import { SiteMark } from "@/features/public-site/components/site-mark";
import { useTranslations } from "next-intl";
import { HowWorksItem } from "@/features/public-site/components/how-works-item";
import { ExperienceCard } from "@/features/public-site/components/experience-card";
import {
  getExperiences,
  type Experience,
} from "@/features/public-site/data/experiences";

const values = [
  {
    icon: publicImages.icons.clarity,
    title: "experiencesPage.honestyTitle",
    description: "experiencesPage.honestyDescription",
  },
  {
    icon: publicImages.icons.respect,
    title: "experiencesPage.responsibilityTitle",
    description: "experiencesPage.responsibilityDescription",
  },
  {
    icon: publicImages.icons.pace,
    title: "experiencesPage.kindnessTitle",
    description: "experiencesPage.kindnessDescription",
  },
  {
    icon: publicImages.icons.details,
    title: "experiencesPage.dedicationTitle",
    description: "experiencesPage.dedicationDescription",
  },
  {
    icon: publicImages.icons.connection,
    title: "experiencesPage.serviceTitle",
    description: "experiencesPage.serviceDescription",
  },
  {
    icon: publicImages.icons.beauty,
    title: "experiencesPage.beautyTitle",
    description: "experiencesPage.beautyDescription",
  },
  {
    icon: publicImages.icons.rest,
    title: "experiencesPage.wellbeingTitle",
    description: "experiencesPage.wellbeingDescription",
  },
  {
    icon: publicImages.icons.discovery,
    title: "experiencesPage.progressTitle",
    description: "experiencesPage.progressDescription",
  },
] as const;

export function ExperiencesPage({
  items,
  mode,
}: {
  items?: Experience[];
  mode?: "intro" | "values";
}) {
  const t = useTranslations("publicSite");
  const experiences = items ?? getExperiences(t);

  return (
    <>
      <div className="page-padding">
        {mode !== "values" && (
          <section className="experiences-section padding-global">
            <div className="container">
              <div className="head">
                <div className="row mobile-column">
                  <div className="column column-3">
                    <div
                      data-anim="experiences-page-title"
                      className="head__title mobile-margin-bottom-24"
                    >
                      <SiteMark className="logo-mini" />
                      <div className="body-md">{t("experiences")}</div>
                    </div>
                  </div>
                  <div className="column column-9">
                    <div className="head__description">
                      <h1
                        data-anim="experiences-page-headline"
                        className="h2 mobile-font-size-36"
                      >
                        <PublicContentText field="title">
                          {t("experiencesPage.headline")}
                        </PublicContentText>
                      </h1>
                      <div
                        data-anim="experiences-page-description"
                        className="body-xl mobile-no-br"
                      >
                        <PublicContentText field="text">
                          {t.rich("experiencesPage.description", {
                            br: () => <br />,
                          })}
                        </PublicContentText>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              {mode !== "intro" && (
                <div className="experiences">
                  {experiences.map((experience) => (
                    <ExperienceCard
                      key={experience.name}
                      experience={experience}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
        {mode !== "intro" && (
          <section className="how-works-section padding-global">
            <div className="container">
              <div className="head">
                <div className="row align-end mobile-column">
                  <div className="column column-6">
                    <div className="head__description mobile-margin-bottom-16">
                      <h2 data-animation="how-works-headline" className="h2">
                        <PublicContentText field="title">
                          {t("experiencesPage.valuesTitle")}
                        </PublicContentText>
                      </h2>
                    </div>
                  </div>
                  <div className="column column-6">
                    <div className="featured-section__head">
                      <div
                        data-animation="how-works-description"
                        className="body-md color-white-60 mobile-no-br"
                      >
                        <PublicContentText field="text">
                          {t.rich("experiencesPage.valuesDescription", {
                            br: () => <br />,
                          })}
                        </PublicContentText>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="how-works">
                {values.map((value, index) => (
                  <HowWorksItem
                    key={value.title}
                    icon={value.icon}
                    number={index + 1}
                    compact
                    title={t.rich(value.title, {
                      emphasis: (chunks) => (
                        <span className="mobile-fw">{chunks}</span>
                      ),
                    })}
                    description={t.rich(value.description, {
                      br: () => <br />,
                    })}
                  />
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
