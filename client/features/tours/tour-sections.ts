import type { TourPage } from "./tours.schema";

export type TourSection =
  | "intro"
  | "summary"
  | "about"
  | "included"
  | "special"
  | "full-program"
  | "daily-schedule"
  | "food"
  | "team"
  | "location"
  | "excluded"
  | "related";

export type TourPreview = {
  selected: string;
  canUpload?: boolean;
  select: (id: string) => void;
  inspect: (id: string) => void;
  insert: (index: number, afterDay?: number) => void;
  change: (page: TourPage) => void;
  replaceImage: (id: string, index: number) => void;
};
