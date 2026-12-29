import { Fragment, type ComponentProps, type ReactNode } from "react";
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
import type { TourPreview } from "@/features/tours/tour-sections";
import {
  getTourLayout,
  type PublicTourCard,
  type TourPageContent,
  type TourBlock,
} from "@/features/tours/tours.schema";

import { PublicImage } from "../components/public-image";
import { RetreatIntro } from "../components/retreat-intro";
import { RetreatNavigation } from "../components/retreat-navigation";
import { RetreatSummary } from "../components/retreat-summary";
import {
  TourCanvasAction,
  TourCanvasInsert,
  TourCanvasPhoto,
  TourCanvasText,
} from "../components/tour-canvas-controls";
import { TourRichContent } from "../components/tour-rich-content";
import { TourRichEditor } from "../components/tour-rich-editor";
import { photoAssetsBySource } from "../data/image-assets";
import { TourReviews } from "../sections/tour-reviews";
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

function RetreatText({
  paragraphs,
  onChange,
}: {
  paragraphs: string[];
  onChange?: (paragraphs: string[]) => void;
}) {
  if (onChange) {
    return (
      <div className="retreat-prose body-md-regular color-white-60">
        {(paragraphs.length ? paragraphs : [""]).map((paragraph, index) => (
          <TourCanvasText
            key={index}
            value={paragraph}
            multiline
            onChange={(value) => {
              const next = [...paragraphs];
              next[index] = value;
              onChange(next);
            }}
          />
        ))}
      </div>
    );
  }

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
  hidden,
  editableTitle,
  onChangeTitle,
}: {
  id: string;
  title: string;
  children: ReactNode;
  preview?: TourPreview;
  visible: boolean;
  hidden: boolean;
  editableTitle: string;
  onChangeTitle: (title: string) => void;
}) {
  const t = useTranslations("publicSite");

  if ((!visible || hidden) && !preview) {
    return null;
  }

  return (
    <section
      id={id}
      className="retreat-page-content-item"
      data-tour-section={id}
      data-tour-selected={preview?.selected === id || undefined}
      data-tour-hidden={(hidden && Boolean(preview)) || undefined}
      onPointerDown={preview && (() => preview.select(id))}
    >
      {(title || preview) && (
        <h2 className="h4">
          {preview ? (
            <TourCanvasText
              label={t("editTourTitle")}
              value={editableTitle}
              placeholder={title || t("editTourTitle")}
              onChange={onChangeTitle}
            />
          ) : (
            title
          )}
          {hidden && (
            <span className="tour-canvas-hidden">{t("hiddenTourBlock")}</span>
          )}
          <TourCanvasAction id={id} preview={preview} />
        </h2>
      )}
      {preview && !visible && (
        <p className="body-sm color-white-60">{t("emptyTourSection")}</p>
      )}
      {children}
    </section>
  );
}

function RetreatCustomBlock({
  block,
  index,
  preview,
  onChange,
}: {
  block: TourBlock;
  index: number;
  preview?: TourPreview;
  onChange: (changes: Partial<TourBlock>) => void;
}) {
  const t = useTranslations("publicSite");
  const { id, kind, text, images, caption, days } = block;
  const gallery = kind === "gallery";
  const hasPhotos = gallery || kind === "image" || kind === "image-text";
  const hasText = kind === "text" || kind === "image-text";
  const editable = preview?.selected === id;

  if (kind === "itinerary") {
    return (
      <RetreatItinerary
        days={days}
        index={index}
        preview={preview}
        onChange={preview && ((days) => onChange({ days }))}
      />
    );
  }

  return (
    <div
      className="retreat-custom-block"
      data-layout={kind === "image-text" ? block.variant : undefined}
    >
      {hasPhotos && (images.length > 0 || preview?.canUpload) && (
        <figure className="retreat-custom-media">
          <div className={gallery ? "retreat-custom-gallery" : undefined}>
            {images.map((image, imageIndex) => (
              <TourCanvasPhoto
                key={imageIndex}
                onReplace={
                  preview?.canUpload
                    ? () => preview.replaceImage(id, imageIndex)
                    : undefined
                }
              >
                <PublicImage
                  src={image}
                  alt={t("retreatPhoto", { number: imageIndex + 1 })}
                />
              </TourCanvasPhoto>
            ))}
            {preview?.canUpload && images.length < (gallery ? 12 : 1) && (
              <TourCanvasPhoto
                onReplace={() => preview.replaceImage(id, images.length)}
              />
            )}
          </div>
          {(caption || preview) && (
            <figcaption>
              {preview ? (
                <TourCanvasText
                  value={caption}
                  onChange={(caption) => onChange({ caption })}
                />
              ) : (
                caption
              )}
            </figcaption>
          )}
        </figure>
      )}
      {hasText &&
        (editable || hasRichText(text)) &&
        (editable ? (
          <TourRichEditor
            lines={text}
            onChange={(text) => onChange({ text })}
          />
        ) : (
          <TourRichContent lines={text} />
        ))}
    </div>
  );
}

function hasRichText(text: TourBlock["text"]) {
  return text.some(({ runs }) => runs.some(({ text }) => text.trim()));
}

function tourBlockHasContent({ kind, text, images, days }: TourBlock) {
  if (kind === "text") {
    return hasRichText(text);
  }
  if (kind === "image-text") {
    return hasRichText(text) || images.length > 0;
  }
  if (kind === "itinerary") {
    return days.some(
      ({ title, description }) => title.trim() || description.trim(),
    );
  }

  return images.length > 0;
}

function RetreatItinerary({
  days,
  index,
  preview,
  onChange,
}: {
  days: TourBlock["days"];
  index: number;
  preview?: TourPreview;
  onChange?: (days: TourBlock["days"]) => void;
}) {
  const t = useTranslations("publicSite");

  return days.map((day, dayIndex) => {
    if (!preview && !day.title.trim() && !day.description.trim()) {
      return null;
    }

    function changeDay(value: Partial<typeof day>) {
      onChange?.(
        days.map((item, position) =>
          position === dayIndex ? { ...item, ...value } : item,
        ),
      );
    }

    return (
      <Fragment key={dayIndex}>
        <div className="retreat-itinerary-day">
          {(day.title || onChange) && (
            <h3 className="body-lg">
              {onChange ? (
                <TourCanvasText
                  label={t("editTourTitle")}
                  value={day.title}
                  onChange={(title) => changeDay({ title })}
                />
              ) : (
                day.title
              )}
            </h3>
          )}
          {onChange ? (
            <div className="retreat-prose body-md-regular color-white-60">
              <TourCanvasText
                value={day.description}
                multiline
                onChange={(description) => changeDay({ description })}
              />
            </div>
          ) : (
            <RetreatText paragraphs={day.description.split("\n")} />
          )}
        </div>
        {dayIndex < days.length - 1 && (
          <TourCanvasInsert
            index={index}
            afterDay={dayIndex}
            preview={preview}
          />
        )}
      </Fragment>
    );
  });
}

export function RetreatPage({
  tour,
  organizer,
  related,
  preview,
  canSubmitInquiry = true,
  booking,
}: {
  tour: TourPageContent;
  organizer?: string;
  related: PublicTourCard[];
  preview?: TourPreview;
  canSubmitInquiry?: boolean;
  booking?: ComponentProps<typeof RetreatSummary>["booking"];
}) {
  const t = useTranslations("publicSite");
  const { page } = tour;
  const layout = getTourLayout(page);
  const food = page.food ?? {
    description: [],
    meals: [],
    diets: [],
    images: [],
  };
  const meeting = page.meeting ?? { address: [], description: [] };
  const program = page.program ?? {
    checkIn: "",
    checkOut: "",
    description: [],
  };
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
  const legacySections = {
    about: {
      title: t("aboutRetreats"),
      visible: hasAbout,
      content: (
        <>
          <RetreatText
            paragraphs={page.about}
            onChange={
              preview && ((about) => preview.change({ ...page, about }))
            }
          />
        </>
      ),
    },
    included: {
      title: t("included"),
      visible: included,
      content: (
        <>
          <div className="retreat-columns">
            {page.included
              .filter(({ items }) => items.some(({ label }) => label.trim()))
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
        </>
      ),
    },
    special: {
      title: t("special"),
      visible: paragraphs(page.special),
      content: (
        <>
          <RetreatText
            paragraphs={page.special}
            onChange={
              preview && ((special) => preview.change({ ...page, special }))
            }
          />
        </>
      ),
    },
    "full-program": {
      title: t("fullProgram"),
      visible: hasProgram,
      content: (
        <>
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
          <RetreatText
            paragraphs={program.description}
            onChange={
              preview &&
              ((description) =>
                preview.change({
                  ...page,
                  program: { ...program, description },
                }))
            }
          />
          <RetreatItinerary
            days={page.itinerary}
            index={layout.blocks.findIndex(
              ({ kind }) => kind === "full-program",
            )}
            preview={preview}
            onChange={
              preview && ((itinerary) => preview.change({ ...page, itinerary }))
            }
          />
        </>
      ),
    },
    "daily-schedule": {
      title: t("dailySchedule"),
      visible: hasSchedule,
      content: (
        <>
          <div className="retreat-page-content-item-calendar">
            {page.schedule
              .filter((item) => item.time.trim() || item.description.trim())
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
          <RetreatText
            paragraphs={page.scheduleDescription}
            onChange={
              preview &&
              ((scheduleDescription) =>
                preview.change({ ...page, scheduleDescription }))
            }
          />
        </>
      ),
    },
    food: {
      title: t("food"),
      visible: hasFood,
      content: (
        <>
          <RetreatText
            paragraphs={food.description}
            onChange={
              preview &&
              ((description) =>
                preview.change({ ...page, food: { ...food, description } }))
            }
          />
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
                <TourCanvasPhoto
                  onReplace={
                    preview?.canUpload
                      ? () => preview.replaceImage("food", index)
                      : undefined
                  }
                >
                  <PublicImage
                    src={src}
                    alt=""
                    className="retreat-page-content-item__photo"
                    sizes="(max-width: 479px) 42vw, 15vw"
                  />
                </TourCanvasPhoto>
                {src.asset && photoAssetsBySource[src.asset]?.location && (
                  <figcaption>
                    {photoAssetsBySource[src.asset].location}
                  </figcaption>
                )}
              </figure>
            ))}
            {preview?.canUpload && food.images.length < 40 && (
              <TourCanvasPhoto
                onReplace={() =>
                  preview.replaceImage("food", food.images.length)
                }
              />
            )}
          </div>
        </>
      ),
    },
    team: {
      title: t("team"),
      visible: hasTeam,
      content: (
        <>
          {page.team.map(
            (member, index) =>
              (preview ||
                member.name.trim() ||
                member.role.trim() ||
                paragraphs(member.bio) ||
                member.image) && (
                <div key={index} className="retreat-page-team">
                  <div className="retreat-page-team__column padding-left-0">
                    <div className="retreat-page-team__head">
                      <h3 className="body-lg">{member.name}</h3>
                      <div className="body-sm">{member.role}</div>
                    </div>
                    <RetreatText
                      paragraphs={member.bio}
                      onChange={
                        preview &&
                        ((bio) =>
                          preview.change({
                            ...page,
                            team: page.team.map((item, position) =>
                              position === index ? { ...item, bio } : item,
                            ),
                          }))
                      }
                    />
                  </div>
                  {(member.image || preview?.canUpload) && (
                    <div className="retreat-page-team__column">
                      <div className="retreat-page-team__visual">
                        <TourCanvasPhoto
                          onReplace={
                            preview?.canUpload
                              ? () => preview.replaceImage("team", index)
                              : undefined
                          }
                        >
                          {member.image && (
                            <PublicImage
                              src={member.image}
                              alt={member.name}
                              className="retreat-page-team__photo"
                            />
                          )}
                        </TourCanvasPhoto>
                      </div>
                    </div>
                  )}
                </div>
              ),
          )}
        </>
      ),
    },
    location: {
      title: t("meetingPlace"),
      visible: hasMeeting,
      content: (
        <>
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
          <RetreatText
            paragraphs={meeting.description}
            onChange={
              preview &&
              ((description) =>
                preview.change({
                  ...page,
                  meeting: { ...meeting, description },
                }))
            }
          />
          {(page.meeting?.image || preview?.canUpload) && (
            <TourCanvasPhoto
              onReplace={
                preview?.canUpload
                  ? () => preview.replaceImage("location", 0)
                  : undefined
              }
            >
              {page.meeting?.image && (
                <PublicImage
                  src={page.meeting.image}
                  alt={page.locationLabel}
                  className="img-fw mobile-square"
                />
              )}
            </TourCanvasPhoto>
          )}
        </>
      ),
    },
    excluded: {
      title: t("notIncluded"),
      visible: excluded,
      content: (
        <>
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
        </>
      ),
    },
  };
  const navigableSections = new Set([
    "about",
    "full-program",
    "food",
    "team",
    "location",
  ]);
  const visibleNavigation = layout.blocks.flatMap((block) => {
    const section = legacySection(block.kind);

    if (block.hidden) {
      return [];
    }
    if (section) {
      return section.visible && navigableSections.has(block.kind)
        ? [{ id: block.id, title: block.title.trim() || section.title }]
        : [];
    }

    return block.title.trim() && tourBlockHasContent(block)
      ? [{ id: block.id, title: block.title }]
      : [];
  });

  function legacySection(kind: TourBlock["kind"]) {
    return Object.hasOwn(legacySections, kind)
      ? legacySections[kind as keyof typeof legacySections]
      : undefined;
  }

  function changeBlock(block: TourBlock, changes: Partial<TourBlock>) {
    preview?.change({
      ...page,
      layout: {
        ...layout,
        blocks: layout.blocks.map((current) =>
          current.id === block.id ? { ...block, ...changes } : current,
        ),
      },
    });
  }

  return (
    <div
      className="page-padding"
      data-tour-editing={Boolean(preview) || undefined}
    >
      <div
        data-tour-section="intro"
        data-tour-selected={preview?.selected === "intro" || undefined}
        onPointerDown={preview && (() => preview.select("intro"))}
      >
        <RetreatIntro
          page={page}
          hero={layout.hero}
          preview={preview}
          titleAction={<TourCanvasAction id="intro" preview={preview} />}
        />
      </div>
      <div className="retreat-page-content">
        <div className="container">
          <div className="retreat-page-content__in">
            <div className="retreat-page-content__description">
              <RetreatNavigation
                className="mobile-visible"
                visible={visibleNavigation}
              />
              <TourCanvasInsert index={0} preview={preview} />
              {layout.blocks.map((block, index) => {
                const section = legacySection(block.kind);

                return (
                  <Fragment key={block.id}>
                    <RetreatSection
                      id={block.id}
                      title={block.title.trim() || section?.title || ""}
                      editableTitle={block.title}
                      onChangeTitle={(title) => changeBlock(block, { title })}
                      preview={preview}
                      hidden={block.hidden}
                      visible={section?.visible ?? tourBlockHasContent(block)}
                    >
                      {section?.content ?? (
                        <RetreatCustomBlock
                          block={block}
                          index={index}
                          preview={preview}
                          onChange={(changes) => changeBlock(block, changes)}
                        />
                      )}
                    </RetreatSection>
                    <TourCanvasInsert index={index + 1} preview={preview} />
                  </Fragment>
                );
              })}
            </div>
            <RetreatSummary
              tour={tour}
              preview={preview}
              canSubmitInquiry={canSubmitInquiry}
              booking={booking}
              titleAction={<TourCanvasAction id="summary" preview={preview} />}
            />
          </div>
        </div>
      </div>
      {!preview && (
        <TourReviews key={tour.slug} slug={tour.slug} organizer={organizer} />
      )}
      {((related.length > 0 && !layout.relatedHidden) || preview) && (
        <div
          data-tour-section="related"
          data-tour-selected={preview?.selected === "related" || undefined}
          data-tour-hidden={
            Boolean(preview && layout.relatedHidden) || undefined
          }
          onPointerDown={preview && (() => preview.select("related"))}
        >
          <FeaturedRetreats
            items={related}
            related
            preview={Boolean(preview)}
            titleAction={
              <>
                {layout.relatedHidden && (
                  <span className="tour-canvas-hidden">
                    {t("hiddenTourBlock")}
                  </span>
                )}
                <TourCanvasAction id="related" preview={preview} />
              </>
            }
          />
        </div>
      )}
    </div>
  );
}
