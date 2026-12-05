import { HomeHero } from "@/features/public-site/sections/home-hero";
import { RetreatCategories } from "@/features/public-site/sections/retreat-categories";
import { AboutSection } from "@/features/public-site/sections/about-section";
import { FeaturedRetreats } from "@/features/public-site/sections/featured-retreats";
import { CombineSection } from "@/features/public-site/sections/combine-section";
import { DestinationSection } from "@/features/public-site/sections/destination-section";
import { HowItWorksSection } from "@/features/public-site/sections/how-it-works-section";
import { ExperiencesSection } from "@/features/public-site/sections/experiences-section";
import type { PublicTourCard } from "@/features/tours/tours.schema";

export function HomePage({ tours }: { tours: PublicTourCard[] }) {
  return (
    <>
      <HomeHero />
      <RetreatCategories />
      <AboutSection tourCount={tours.length} />
      <FeaturedRetreats items={tours} />
      <CombineSection />
      <DestinationSection />
      <HowItWorksSection />
      <ExperiencesSection />
    </>
  );
}
