"use client";

import { MapPin, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { Separator } from "@/components/ui/separator";
import { PublicImage } from "./public-image";
import { usePublicPortalContainer } from "./public-experience";
import type { Experience } from "../data/experiences";

export function ExperienceCard({ experience }: { experience: Experience }) {
  const t = useTranslations("publicSite");
  const portalContainer = usePublicPortalContainer();
  const mobile = useIsMobile();
  const trigger = (
    <Button
      variant="ghost"
      className="experience-trigger h-auto items-stretch rounded-none p-0"
      aria-label={t("viewExperience", { name: experience.name })}
    >
      <div className="experience-card__visual">
        <PublicImage
          src={experience.image}
          alt={experience.name}
          className="experience-card__photo"
        />
        <div className="experience-card__head">
          <div className="body-lg">{experience.name}</div>
          <div className="body-sm">{experience.specialty}</div>
        </div>
      </div>
    </Button>
  );
  const description = `${experience.specialty} · ${experience.location}`;
  const details = (
    <>
      <div className="experience-bio">
        {experience.bio.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <Separator />
      <dl className="experience-stats">
        <div>
          <dt>{t("experienceSetting")}</dt>
          <dd>
            <MapPin aria-hidden="true" />
            {experience.setting}
          </dd>
        </div>
        <div>
          <dt>{t("experiencePace")}</dt>
          <dd>
            <Sparkles aria-hidden="true" />
            {experience.pace}
          </dd>
        </div>
      </dl>
    </>
  );

  return (
    <Card className="experience-card rounded-none bg-transparent shadow-none ring-0">
      {mobile ? (
        <Sheet>
          <SheetTrigger render={trigger} />
          {portalContainer && (
            <SheetContent
              portalContainer={portalContainer}
              side="bottom"
              className="experience-profile rounded-t-2xl"
            >
              <SheetHeader className="p-0 pe-8">
                <SheetTitle>{experience.name}</SheetTitle>
                <SheetDescription>{description}</SheetDescription>
              </SheetHeader>
              {details}
            </SheetContent>
          )}
        </Sheet>
      ) : (
        <Popover>
          <PopoverTrigger openOnHover delay={150} render={trigger} />
          {portalContainer && (
            <PopoverContent
              portalContainer={portalContainer}
              className="experience-profile"
              side="right"
              align="start"
            >
              <PopoverHeader>
                <PopoverTitle>{experience.name}</PopoverTitle>
                <PopoverDescription>{description}</PopoverDescription>
              </PopoverHeader>
              {details}
            </PopoverContent>
          )}
        </Popover>
      )}
    </Card>
  );
}
