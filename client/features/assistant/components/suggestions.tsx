import { ArrowUpRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePublicTours } from "@/features/tours/tours.queries";
import type { TourLocale } from "@/features/tours/tours.schema";
import { Link } from "@/i18n/navigation";
import type { AssistantReply } from "../assistant.schema";
import { TourCard, type TourActions } from "./tour-card";

export function Suggestions({
  tours,
  sources,
  quotes,
  onNavigate,
  onConsult,
}: Pick<AssistantReply, "tours" | "sources" | "quotes"> & TourActions) {
  const t = useTranslations("Assistant");
  const locale = useLocale() as TourLocale;
  const cards = [...tours];
  const covered = new Set(tours.map((tour) => tour.path));

  for (const quote of quotes) {
    if (!quote.issue && quote.totalVnd != null) {
      covered.add(quote.publicPath);
    }
  }

  const resolveLinks =
    !covered.size && sources.some(({ path }) => path.startsWith("/retreats/"));
  const { data: catalog } = usePublicTours(locale, resolveLinks);

  if (resolveLinks && catalog) {
    for (const { path, title } of sources) {
      const tour = catalog.find((item) => item.publicPath === path);

      if (tour && !covered.has(path)) {
        cards.push({ title, path, slug: tour.slug });
        covered.add(path);
      }
      if (cards.length === 3) {
        break;
      }
    }
  }

  const references = sources.filter(({ path }) => !covered.has(path));

  return (
    <>
      {!!cards.length && (
        <ul className="divide-y divide-primary/10 overflow-hidden rounded-2xl border border-primary/10 bg-card">
          {cards.map((tour, index) => (
            <li key={tour.departureId ?? tour.path}>
              <TourCard
                tour={tour}
                position={tours.length > 1 ? index + 1 : undefined}
                onConsult={onConsult}
                onNavigate={onNavigate}
              />
            </li>
          ))}
        </ul>
      )}
      {!!references.length && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <strong>{t("sources")}</strong>
          {references.map((source) => (
            <Link
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-primary hover:bg-accent"
              key={source.path}
              href={source.path}
              onClick={onNavigate}
            >
              {source.title}
              <ArrowUpRight className="size-3 shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
