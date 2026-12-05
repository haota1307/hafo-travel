import type { ReactNode } from "react";
import {
  BedDouble,
  Check,
  Coffee,
  Flower2,
  HandHeart,
  Leaf,
  MapPin,
  Sparkles,
  Users,
  Utensils,
  Wifi,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { TourPreview, TourSection } from "@/features/tours/tour-sections";
import type {
  PublicTourCard,
  PublicTourDetail,
} from "@/features/tours/tours.schema";

import { PublicImage } from "../components/public-image";
import { RetreatIntro } from "../components/retreat-intro";
import { RetreatNavigation } from "../components/retreat-navigation";
import { RetreatSummary } from "../components/retreat-summary";
import { photoAssetsBySource } from "../data/image-assets";
import { FeaturedRetreats } from "../sections/featured-retreats";

const inclusionIcons: Record<string, LucideIcon> = {
  accomodation: BedDouble,
  meals: Utensils,
  tea: Coffee,
  meditation: Flower2,
  workshops: Sparkles,
  "integration-icon": Users,
  optional: Leaf,
  integration: HandHeart,
  support: HandHeart,
  wifi: Wifi,
};

function RetreatText({ paragraphs }: { paragraphs: string[] }) {
  return (
    <div className="retreat-prose body-md-regular color-white-60">
      {paragraphs
        .filter((paragraph) => paragraph.trim())
        .map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
    </div>
  );
}

function RetreatSection({
  id,
  title,
  children,
  preview,
  visible,
}: {
  id: TourSection;
  title: string;
  children: ReactNode;
  preview?: TourPreview;
  visible: boolean;
}) {
  const t = useTranslations("publicSite");

  if (!visible && !preview) {
    return null;
  }

  return (
    <section
      id={id}
      className="retreat-page-content-item"
      data-tour-section={id}
    >
      <h2 className="h4">{title}</h2>
      <PreviewAction section={id} preview={preview} />
      {visible ? (
        children
      ) : (
        <p className="body-sm color-white-60">{t("emptyTourSection")}</p>
      )}
    </section>
  );
}

function PreviewAction({
  section,
  preview,
}: {
  section: TourSection;
  preview?: TourPreview;
}) {
  const t = useTranslations("publicSite");

  if (!preview) {
    return null;
  }

  return (
    <button
      type="button"
      className="tour-preview-action"
      aria-pressed={preview.section === section}
      onClick={() => preview.select(section)}
    >
      {t("editTourSection")}
    </button>
  );
}

export function RetreatPage({
  tour,
  related,
  preview,
}: {
  tour: PublicTourDetail;
  related: PublicTourCard[];
  preview?: TourPreview;
}) {
  const t = useTranslations("publicSite");
  const { page } = tour;
  const paragraphs = (lines: string[] = []) =>
    lines.some((line) => line.trim());
  const included = page.included.some(({ items }) =>
    items.some(({ label }) => label.trim()),
  );
  const excluded = page.excluded.some(({ items }) => paragraphs(items));
  const hasProgram = Boolean(
    page.program?.checkIn.trim() ||
    page.program?.checkOut.trim() ||
    paragraphs(page.program?.description) ||
    page.itinerary.some((day) => day.title.trim() || day.description.trim()),
  );
  const hasSchedule =
    page.schedule.some((item) => item.time.trim() || item.description.trim()) ||
    paragraphs(page.scheduleDescription);
  const hasFood = Boolean(
    page.food &&
    (paragraphs(page.food.description) ||
      paragraphs(page.food.meals) ||
      paragraphs(page.food.diets) ||
      page.food.images.length),
  );
  const hasTeam = page.team.some(
    (member) =>
      member.name.trim() ||
      member.role.trim() ||
      paragraphs(member.bio) ||
      member.image,
  );
  const hasMeeting = Boolean(
    page.meeting &&
    (paragraphs(page.meeting.address) ||
      paragraphs(page.meeting.description) ||
      page.meeting.image),
  );
  const hasAbout = paragraphs(page.about);
  const visibleNavigation = [
    ...(hasAbout ? ["about"] : []),
    ...(hasProgram ? ["full-program"] : []),
    ...(hasFood ? ["food"] : []),
    ...(hasTeam ? ["team"] : []),
    ...(hasMeeting ? ["location"] : []),
  ];

  return (
    <div className="page-padding">
      <div data-tour-section="intro">
        <RetreatIntro page={page} preview={Boolean(preview)} />
        <PreviewAction section="intro" preview={preview} />
      </div>
      <div className="retreat-page-content">
        <div className="container">
          <div className="retreat-page-content__in">
            <div className="retreat-page-content__description">
              <RetreatNavigation
                className="mobile-visible"
                visible={visibleNavigation}
              />
              <RetreatSection
                id="about"
                title={t("aboutRetreats")}
                preview={preview}
                visible={hasAbout}
              >
                <RetreatText paragraphs={page.about} />
              </RetreatSection>
              <RetreatSection
                id="included"
                title={t("included")}
                preview={preview}
                visible={included}
              >
                <div className="retreat-columns">
                  {page.included
                    .filter(({ items }) =>
                      items.some(({ label }) => label.trim()),
                    )
                    .map(({ items }, index) => (
                      <ul key={index} className="retreat-checklist">
                        {items
                          .filter(({ label }) => label.trim())
                          .map(({ icon, label }, itemIndex) => {
                            const Icon = Object.hasOwn(inclusionIcons, icon)
                              ? inclusionIcons[icon]
                              : Check;

                            return (
                              <li key={itemIndex}>
                                <Icon aria-hidden="true" />
                                <span>{label}</span>
                              </li>
                            );
                          })}
                      </ul>
                    ))}
                </div>
              </RetreatSection>
              <RetreatSection
                id="special"
                title={t("special")}
                preview={preview}
                visible={paragraphs(page.special)}
              >
                <RetreatText paragraphs={page.special} />
              </RetreatSection>
              <RetreatSection
                id="full-program"
                title={t("fullProgram")}
                preview={preview}
                visible={hasProgram}
              >
                {(page.program?.checkIn || page.program?.checkOut) && (
                  <div className="retreat-check-times">
                    {page.program.checkIn && (
                      <span>
                        {t("checkIn")} {page.program.checkIn}
                      </span>
                    )}
                    {page.program.checkOut && (
                      <span>
                        {t("checkOut")} {page.program.checkOut}
                      </span>
                    )}
                  </div>
                )}
                <RetreatText paragraphs={page.program?.description ?? []} />
                {page.itinerary
                  .filter((day) => day.title.trim() || day.description.trim())
                  .map((day, index) => (
                    <div key={index} className="retreat-itinerary-day">
                      {day.title && <h3 className="body-lg">{day.title}</h3>}
                      <RetreatText paragraphs={day.description.split("\n")} />
                    </div>
                  ))}
              </RetreatSection>
              <RetreatSection
                id="daily-schedule"
                title={t("dailySchedule")}
                preview={preview}
                visible={hasSchedule}
              >
                <div className="retreat-page-content-item-calendar">
                  {page.schedule
                    .filter(
                      (item) => item.time.trim() || item.description.trim(),
                    )
                    .map((item, index) => (
                      <div
                        key={index}
                        className="retreat-page-content-item-calendar__item"
                      >
                        <div className="body-lg">{item.time}</div>
                        <div className="body-md color-white-40">
                          {item.description}
                        </div>
                      </div>
                    ))}
                </div>
                <RetreatText paragraphs={page.scheduleDescription} />
              </RetreatSection>
              <RetreatSection
                id="food"
                title={t("food")}
                preview={preview}
                visible={hasFood}
              >
                <RetreatText paragraphs={page.food?.description ?? []} />
                <div className="retreat-columns">
                  {[
                    {
                      label: t("mealsProvided"),
                      items: page.food?.meals ?? [],
                    },
                    { label: t("dietsCatered"), items: page.food?.diets ?? [] },
                  ]
                    .filter(({ items }) => paragraphs(items))
                    .map(({ label, items }) => (
                      <div key={label}>
                        <h3 className="body-lg">{label}</h3>
                        <ul className="retreat-checklist">
                          {items
                            .filter((item) => item.trim())
                            .map((item, index) => (
                              <li key={index}>
                                <Check aria-hidden="true" />
                                <span>{item}</span>
                              </li>
                            ))}
                        </ul>
                      </div>
                    ))}
                </div>
                <div className="retreat-page-content-item__photos">
                  {page.food?.images.map((src, index) => (
                    <figure key={index} className="site-food-photo">
                      <PublicImage
                        src={src}
                        alt=""
                        className="retreat-page-content-item__photo"
                        sizes="(max-width: 479px) 42vw, 15vw"
                      />
                      {src.asset &&
                        photoAssetsBySource[src.asset]?.location && (
                          <figcaption>
                            {photoAssetsBySource[src.asset].location}
                          </figcaption>
                        )}
                    </figure>
                  ))}
                </div>
              </RetreatSection>
              <RetreatSection
                id="team"
                title={t("team")}
                preview={preview}
                visible={hasTeam}
              >
                {page.team
                  .filter(
                    (member) =>
                      member.name.trim() ||
                      member.role.trim() ||
                      paragraphs(member.bio) ||
                      member.image,
                  )
                  .map((member, index) => (
                    <div key={index} className="retreat-page-team">
                      <div className="retreat-page-team__column padding-left-0">
                        <div className="retreat-page-team__head">
                          <h3 className="body-lg">{member.name}</h3>
                          <div className="body-sm">{member.role}</div>
                        </div>
                        <RetreatText paragraphs={member.bio} />
                      </div>
                      {member.image && (
                        <div className="retreat-page-team__column">
                          <div className="retreat-page-team__visual">
                            <PublicImage
                              src={member.image}
                              alt={member.name}
                              className="retreat-page-team__photo"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
              </RetreatSection>
              <RetreatSection
                id="location"
                title={t("meetingPlace")}
                preview={preview}
                visible={hasMeeting}
              >
                {paragraphs(page.meeting?.address) && (
                  <div className="retreat-address">
                    <MapPin aria-hidden="true" />
                    <address>
                      {page.meeting?.address
                        .filter((line) => line.trim())
                        .map((line, index) => (
                          <div key={index}>{line}</div>
                        ))}
                    </address>
                  </div>
                )}
                <RetreatText paragraphs={page.meeting?.description ?? []} />
                {page.meeting?.image && (
                  <PublicImage
                    src={page.meeting.image}
                    alt={page.locationLabel}
                    className="img-fw mobile-square"
                  />
                )}
              </RetreatSection>
              <RetreatSection
                id="excluded"
                title={t("notIncluded")}
                preview={preview}
                visible={excluded}
              >
                <div className="retreat-columns">
                  {page.excluded
                    .filter(({ items }) => paragraphs(items))
                    .map(({ items }, index) => (
                      <ul className="retreat-checklist" key={index}>
                        {items
                          .filter((item) => item.trim())
                          .map((item, itemIndex) => (
                            <li key={itemIndex}>
                              <X aria-hidden="true" />
                              <span>{item}</span>
                            </li>
                          ))}
                      </ul>
                    ))}
                </div>
              </RetreatSection>
            </div>
            <RetreatSummary
              tour={tour}
              visible={visibleNavigation}
              preview={Boolean(preview)}
            >
              <PreviewAction section="summary" preview={preview} />
            </RetreatSummary>
          </div>
        </div>
      </div>
      {(related.length > 0 || preview) && (
        <div data-tour-section="related">
          <FeaturedRetreats
            items={related}
            related
            preview={Boolean(preview)}
          />
          <PreviewAction section="related" preview={preview} />
        </div>
      )}
    </div>
  );
}
