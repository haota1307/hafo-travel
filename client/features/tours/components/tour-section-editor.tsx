"use client";

import { useTranslations } from "next-intl";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { PublicImage } from "@/features/public-site/components/public-image";
import type { TourSection } from "../tour-sections";
import type { PublicTourCard, TourPage } from "../tours.schema";
import {
  TourIconSelect,
  TourImageField,
  TourImageList,
  TourItemList,
  TourNumberField,
  TourTextField,
  TourTextList,
} from "./tour-editor-fields";

export function TourSectionEditor({
  page,
  section,
  update,
  canUpload,
  onBusy,
  relatedOptions,
}: {
  page: TourPage;
  section: TourSection;
  update: <K extends keyof TourPage>(key: K, value: TourPage[K]) => void;
  canUpload: boolean;
  onBusy: (busy: boolean) => void;
  relatedOptions: PublicTourCard[];
}) {
  const t = useTranslations("tourManagement");
  const upload = { canUpload, onBusy };

  switch (section) {
    case "intro":
      return (
        <>
          <TourTextField
            label={t("title")}
            value={page.title}
            onChange={(value) => update("title", value)}
            required
          />
          <TourTextField
            label={t("description")}
            value={page.description}
            onChange={(value) => update("description", value)}
            multiline
          />
          <TourImageList
            label={t("gallery")}
            images={page.images}
            onChange={(value) => update("images", value)}
            max={4}
            {...upload}
          />
        </>
      );
    case "summary":
      return (
        <>
          <TourTextField
            label={t("displayLocation")}
            value={page.locationLabel}
            onChange={(value) => update("locationLabel", value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <TourNumberField
              label={t("durationDays")}
              value={page.durationDays}
              onChange={(value) => update("durationDays", value)}
            />
            <TourNumberField
              label={t("durationNights")}
              value={page.durationNights}
              onChange={(value) => update("durationNights", value)}
            />
          </div>
          <TourTextField
            label={t("guests")}
            value={page.guests}
            onChange={(value) => update("guests", value)}
          />
          <TourImageField
            label={t("cover")}
            image={page.coverImage}
            onChange={(value) => update("coverImage", value)}
            required={!page.images.length}
            {...upload}
          >
            {!page.coverImage && page.images.length > 0 && (
              <figure className="grid gap-1.5">
                <PublicImage
                  src={page.images[0]}
                  alt=""
                  className="aspect-video w-full rounded-md object-cover"
                />
                <figcaption className="text-xs text-muted-foreground">
                  {t("galleryCover")}
                </figcaption>
              </figure>
            )}
          </TourImageField>
          <TourTextList
            label={t("cardTitle")}
            addLabel={t("add.cardTitleLine")}
            items={page.cardTitle}
            onChange={(value) => update("cardTitle", value)}
            maxLength={256}
          />
          <TourItemList
            label={t("cardProperties")}
            items={page.cardProperties}
            onChange={(value) => update("cardProperties", value)}
            addItem={{
              label: t("add.cardDetail"),
              create: () => ({ label: "", detail: "" }),
            }}
            render={(item, change, _, actions) => (
              <>
                <TourTextField
                  label={t("label")}
                  labelActions={actions}
                  value={item.label}
                  onChange={(label) => change({ ...item, label })}
                />
                <TourTextField
                  label={t("detail")}
                  value={item.detail}
                  onChange={(detail) => change({ ...item, detail })}
                />
              </>
            )}
          />
        </>
      );
    case "about":
    case "special":
      return (
        <TourTextList
          label={t("paragraph")}
          addLabel={t("add.paragraph")}
          hideHeading
          items={page[section]}
          onChange={(value) => update(section, value)}
          multiline
        />
      );
    case "included":
      return [0, 1].map((index) => (
        <TourItemList
          key={index}
          label={t("column", { number: index + 1 })}
          items={page.included[index]?.items ?? []}
          onChange={(items) =>
            update(
              "included",
              [0, 1].map((position) =>
                position === index
                  ? { items }
                  : (page.included[position] ?? { items: [] }),
              ),
            )
          }
          addItem={{
            label: t("add.includedItem"),
            create: () => ({ icon: "check", label: "" }),
          }}
          render={(item, change, _, actions) => (
            <>
              <TourTextField
                label={t("label")}
                labelActions={actions}
                value={item.label}
                onChange={(label) => change({ ...item, label })}
              />
              <TourIconSelect
                label={t("icon")}
                value={item.icon}
                onChange={(icon) => change({ ...item, icon })}
              />
            </>
          )}
        />
      ));
    case "full-program": {
      const program = page.program ?? {
        checkIn: "",
        checkOut: "",
        description: [],
      };

      return (
        <>
          <TourTextField
            label={t("checkIn")}
            value={program.checkIn}
            onChange={(checkIn) => update("program", { ...program, checkIn })}
          />
          <TourTextField
            label={t("checkOut")}
            value={program.checkOut}
            onChange={(checkOut) => update("program", { ...program, checkOut })}
          />
          <TourTextList
            label={t("paragraph")}
            addLabel={t("add.paragraph")}
            hideHeading
            items={program.description}
            onChange={(description) =>
              update("program", { ...program, description })
            }
            multiline
          />
          <TourItemList
            label={t("itinerary")}
            items={page.itinerary}
            onChange={(value) => update("itinerary", value)}
            addItem={{
              label: t("add.itineraryDay"),
              create: () => ({ title: "", description: "" }),
            }}
            max={365}
            render={(item, change, _, actions) => (
              <>
                <TourTextField
                  label={t("dayTitle")}
                  labelActions={actions}
                  value={item.title}
                  onChange={(title) => change({ ...item, title })}
                />
                <TourTextField
                  label={t("dayDescription")}
                  value={item.description}
                  onChange={(description) => change({ ...item, description })}
                  multiline
                />
              </>
            )}
          />
        </>
      );
    }
    case "daily-schedule":
      return (
        <>
          <TourItemList
            label={t("timeline")}
            items={page.schedule}
            onChange={(value) => update("schedule", value)}
            addItem={{
              label: t("add.scheduleTime"),
              create: () => ({ time: "", description: "" }),
            }}
            render={(item, change, _, actions) => (
              <>
                <TourTextField
                  label={t("time")}
                  labelActions={actions}
                  value={item.time}
                  onChange={(time) => change({ ...item, time })}
                />
                <TourTextField
                  label={t("description")}
                  value={item.description}
                  onChange={(description) => change({ ...item, description })}
                  multiline
                />
              </>
            )}
          />
          <TourTextList
            label={t("paragraph")}
            addLabel={t("add.paragraph")}
            hideHeading
            items={page.scheduleDescription}
            onChange={(value) => update("scheduleDescription", value)}
            multiline
          />
        </>
      );
    case "food": {
      const food = page.food ?? {
        description: [],
        meals: [],
        diets: [],
        images: [],
      };

      return (
        <>
          <TourTextList
            label={t("paragraph")}
            addLabel={t("add.paragraph")}
            hideHeading
            items={food.description}
            onChange={(description) => update("food", { ...food, description })}
            multiline
          />
          <TourTextList
            label={t("meals")}
            addLabel={t("add.meal")}
            items={food.meals}
            onChange={(meals) => update("food", { ...food, meals })}
          />
          <TourTextList
            label={t("diets")}
            addLabel={t("add.diet")}
            items={food.diets}
            onChange={(diets) => update("food", { ...food, diets })}
          />
          <TourImageList
            label={t("image")}
            images={food.images}
            onChange={(images) => update("food", { ...food, images })}
            max={40}
            {...upload}
          />
        </>
      );
    }
    case "team":
      return (
        <TourItemList
          items={page.team}
          onChange={(value) => update("team", value)}
          addItem={{
            label: t("add.member"),
            create: () => ({ name: "", role: "", bio: [] }),
          }}
          max={40}
          render={(member, change, _, actions) => (
            <>
              <TourTextField
                label={t("name")}
                labelActions={actions}
                value={member.name}
                onChange={(name) => change({ ...member, name })}
              />
              <TourTextField
                label={t("role")}
                value={member.role}
                onChange={(role) => change({ ...member, role })}
              />
              <TourTextList
                label={t("bio")}
                addLabel={t("add.bioParagraph")}
                items={member.bio}
                onChange={(bio) => change({ ...member, bio })}
                multiline
              />
              <TourImageField
                label={t("image")}
                image={member.image}
                onChange={(image) => change({ ...member, image })}
                {...upload}
              />
            </>
          )}
        />
      );
    case "location": {
      const meeting = page.meeting ?? { address: [], description: [] };

      return (
        <>
          <TourTextList
            label={t("address")}
            addLabel={t("add.addressLine")}
            items={meeting.address}
            onChange={(address) => update("meeting", { ...meeting, address })}
          />
          <TourTextList
            label={t("paragraph")}
            addLabel={t("add.paragraph")}
            hideHeading
            items={meeting.description}
            onChange={(description) =>
              update("meeting", { ...meeting, description })
            }
            multiline
          />
          <TourImageField
            label={t("image")}
            image={meeting.image}
            onChange={(image) => update("meeting", { ...meeting, image })}
            {...upload}
          />
        </>
      );
    }
    case "excluded":
      return [0, 1].map((index) => (
        <TourTextList
          key={index}
          label={t("column", { number: index + 1 })}
          addLabel={t("add.excludedItem")}
          items={page.excluded[index]?.items ?? []}
          onChange={(items) =>
            update(
              "excluded",
              [0, 1].map((position) =>
                position === index
                  ? { items }
                  : (page.excluded[position] ?? { items: [] }),
              ),
            )
          }
        />
      ));
    case "related": {
      const options = relatedOptions
        .filter(({ slug }) => !page.relatedSlugs.includes(slug))
        .map(({ slug, title }) => ({ value: slug, label: title.join(" ") }));

      return (
        <TourItemList
          items={page.relatedSlugs}
          onChange={(value) => update("relatedSlugs", value)}
          render={(slug, _change, _index, actions) => (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium wrap-anywhere">
                {relatedOptions
                  .find((option) => option.slug === slug)
                  ?.title.join(" ") ?? slug}
              </span>
              {actions}
            </div>
          )}
        >
          {options.length > 0 && (
            <FormCombobox
              name="related-tour"
              label={t("relatedTour")}
              options={options}
              selection={{
                value: "",
                onChange: (value) => {
                  if (value && !page.relatedSlugs.includes(value)) {
                    update("relatedSlugs", [...page.relatedSlugs, value]);
                  }
                },
                onBlur: () => {},
                invalid: false,
              }}
            />
          )}
        </TourItemList>
      );
    }
  }
}
