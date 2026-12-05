export const tourSections = [
  "intro",
  "summary",
  "about",
  "included",
  "special",
  "full-program",
  "daily-schedule",
  "food",
  "team",
  "location",
  "excluded",
  "related",
] as const;

export type TourSection = (typeof tourSections)[number];

export type TourPreview = {
  section: TourSection;
  select: (section: TourSection) => void;
};
