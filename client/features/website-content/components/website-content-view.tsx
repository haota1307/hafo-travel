"use client";

import {
  NextIntlClientProvider,
  useMessages,
  useTranslations,
  type AbstractIntlMessages,
} from "next-intl";
import type { ReactNode } from "react";
import type { WebsiteContentEditing } from "./website-content-canvas-controls";
import { WebsiteContentRenderer } from "@/features/website-content/components/website-content-renderer";
import { ExperienceCard } from "@/features/public-site/components/experience-card";
import { PublicContentText } from "@/features/public-site/components/public-content-text";
import { ExperiencesPage } from "@/features/public-site/pages/experiences-page";
import { ContactsPage } from "@/features/public-site/pages/contacts-page";
import type { ContactFormProps } from "@/features/public-site/components/contact-form";
import type { Experience } from "@/features/public-site/data/experiences";
import { HomeHero } from "@/features/public-site/sections/home-hero";
import { RetreatCategories } from "@/features/public-site/sections/retreat-categories";
import { AboutSection } from "@/features/public-site/sections/about-section";
import { FeaturedRetreats } from "@/features/public-site/sections/featured-retreats";
import { CombineSection } from "@/features/public-site/sections/combine-section";
import { DestinationSection } from "@/features/public-site/sections/destination-section";
import { HowItWorksSection } from "@/features/public-site/sections/how-it-works-section";
import { ExperiencesSection } from "@/features/public-site/sections/experiences-section";
import type { PublicTourCard } from "@/features/tours/tours.schema";
import {
  experienceItems,
  type ContentBlock,
  type PublicContent,
} from "../website-content.schema";

export function WebsiteContentView({
  content,
  links,
  tours = [],
  experiences,
  contact,
  settings,
  editing,
}: {
  content: PublicContent;
  links: Record<string, string>;
  tours?: PublicTourCard[];
  experiences?: Experience[];
  contact?: ContactFormProps;
  settings?: { email: string; phone: string };
  editing?: WebsiteContentEditing;
}) {
  const t = useTranslations("publicSite");
  const messages = useMessages();
  const publicMessages = messages.publicSite as AbstractIntlMessages;

  const scope = (
    block: ContentBlock,
    namespace: string,
    children: ReactNode,
    titleKey = "headline",
    textKey = "description",
  ) => (
    <NextIntlClientProvider
      locale={content.locale}
      messages={{
        ...messages,
        publicSite: {
          ...publicMessages,
          [namespace]: {
            ...(publicMessages[namespace] as AbstractIntlMessages),
            ...block.fields,
            [titleKey]: block.title,
            [textKey]: block.text,
          },
        },
      }}
    >
      {children}
    </NextIntlClientProvider>
  );
  const legal = content.key === "terms" || content.key === "privacy";
  const sections = content.page.blocks.filter(
    (block) => !block.hidden && block.type === "legal-section",
  );
  const slots = {
    "home-hero": (block: ContentBlock) =>
      scope(block, "hero", <HomeHero image={block.image} />),
    "home-categories": (block: ContentBlock) =>
      scope(
        block,
        "categories",
        <RetreatCategories
          images={Object.fromEntries(
            block.items.map((item) => [item.key, item.image]),
          )}
        />,
      ),
    "home-about": (block: ContentBlock) =>
      scope(
        block,
        "about",
        <AboutSection tourCount={tours.length} image={block.image} />,
      ),
    "featured-retreats": (block: ContentBlock) => {
      const fields = { ...block.fields };
      const defaults = publicMessages.featured as AbstractIntlMessages;

      if (["Xem bộ sưu tập", "View the collection"].includes(fields.seeAll)) {
        delete fields.seeAll;
      }

      const legacyDescription = [
        "Sáu ý tưởng khám phá Việt Nam.<br></br>Tìm một nơi phù hợp với nhịp điệu của bạn.",
        "Six ideas for discovering Vietnam.<br></br>Find a place that feels right for your pace.",
      ].includes(block.text);

      return scope(
        {
          ...block,
          fields,
          text: legacyDescription ? String(defaults.description) : block.text,
        },
        "featured",
        <FeaturedRetreats
          items={tours}
          selected={block.items.map(({ slug }) => slug)}
        />,
      );
    },
    "home-combine": (block: ContentBlock) =>
      scope(block, "combine", <CombineSection image={block.image} />),
    "home-destinations": (block: ContentBlock) =>
      scope(
        block,
        "destinations",
        <DestinationSection
          images={Object.fromEntries(
            block.items.map((item) => [item.key, item.image]),
          )}
        />,
      ),
    "home-how-it-works": (block: ContentBlock) =>
      scope(block, "howItWorks", <HowItWorksSection />),
    "shared-experiences": (block: ContentBlock) =>
      scope(block, "practitioners", <ExperiencesSection items={experiences} />),
    "experiences-intro": (block: ContentBlock) =>
      scope(block, "experiencesPage", <ExperiencesPage mode="intro" />),
    "experiences-values": (block: ContentBlock) =>
      scope(
        block,
        "experiencesPage",
        <ExperiencesPage mode="values" />,
        "valuesTitle",
        "valuesDescription",
      ),
    "experience-cards": (block: ContentBlock) => (
      <div className="page-padding">
        <section className="experiences-section padding-global">
          <div className="container">
            <div className="experiences">
              {experienceItems(block)?.map((experience, index) => (
                <ExperienceCard key={index} experience={experience} />
              ))}
            </div>
          </div>
        </section>
      </div>
    ),
    "contact-form": (block: ContentBlock) => (
      <ContactsPage
        {...contact}
        content={{
          title: block.title,
          text: block.text,
          image: block.image,
          label: block.fields.label || "",
        }}
      />
    ),
    "legal-intro": (block: ContentBlock) => (
      <div className="legal-intro padding-global">
        <div className="container">
          <div className="legal-intro__in">
            <h1 className="h2">
              <PublicContentText field="title">{block.title}</PublicContentText>
            </h1>
            <p className="body-xl color-white-60">{block.fields.updated}</p>
            <p className="body-md-regular color-white-60">
              <PublicContentText field="text">{block.text}</PublicContentText>
            </p>
          </div>
        </div>
      </div>
    ),
    "legal-section": (block: ContentBlock) => (
      <section className="legal-content__section">
        <h2 id={`legal-${block.id}`} className="h4">
          <PublicContentText field="title">{block.title}</PublicContentText>
        </h2>
        {editing ? (
          <div className="body-md-regular color-white-60 whitespace-pre-line">
            <PublicContentText field="text">{block.text}</PublicContentText>
          </div>
        ) : (
          block.text.split("\n\n").map((paragraph, index) => (
            <p key={index} className="body-md-regular color-white-60">
              {paragraph}
            </p>
          ))
        )}
      </section>
    ),
    "legal-contact": (block: ContentBlock) => (
      <div className="legal-content__section">
        <h2 className="h4">
          <PublicContentText field="title">{block.title}</PublicContentText>
        </h2>
        {settings?.email && (
          <a className="link" href={`mailto:${settings.email}`}>
            {settings.email}
          </a>
        )}
        {settings?.phone && (
          <a className="link" href={`tel:${settings.phone.replace(/\s/g, "")}`}>
            {settings.phone}
          </a>
        )}
      </div>
    ),
  };
  const renderer = (
    <WebsiteContentRenderer
      page={content.page}
      links={links}
      slots={slots}
      editing={editing}
    />
  );

  return (
    <>
      {legal ? (
        <div className="page-padding">
          <div className="legal-content">
            <div className="container">
              <div className="legal-content__in">
                <div className="legal-content__text">{renderer}</div>
                <aside className="legal-content__sidebar">
                  <nav className="legal-nav" aria-label={t("legal.contents")}>
                    <div className="body-lg">{t("legal.contents")}</div>
                    <div className="legal-nav__items">
                      {sections.map((section) => (
                        <a
                          key={section.id}
                          href={`#legal-${section.id}`}
                          className="legal-nav__link"
                        >
                          {section.title}
                        </a>
                      ))}
                    </div>
                  </nav>
                </aside>
              </div>
            </div>
          </div>
        </div>
      ) : (
        renderer
      )}
    </>
  );
}
