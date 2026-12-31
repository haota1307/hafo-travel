import { memo, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { TourComparison } from "./tour-comparison";
import Markdown from "react-markdown";
import { formatDateOnly } from "@/lib/format-date-time";
import type { AssistantReply } from "../assistant.schema";
import { AssistantAvatar } from "./assistant-mascot";
import { QuoteCard } from "./quote-card";
import { Suggestions } from "./suggestions";
import type { TourActions } from "./tour-card";

const allowedElements = [
  "p",
  "strong",
  "em",
  "ul",
  "ol",
  "li",
  "br",
  "code",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
];

function departureLabel(value: string) {
  return value
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, " ")
    .trim();
}

const listItem = /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/;

function splitAtDepartures({ text, tours }: AssistantReply) {
  if (!tours.length) {
    return [text];
  }

  const lines = text.split("\n");
  const start = lines.findIndex((line) => listItem.test(line));
  const matches =
    start >= 0 &&
    tours.every((tour, index) => {
      const line = lines[start + index]?.match(listItem)?.[1];

      if (!line || !tour.departureDate) {
        return false;
      }

      return (
        departureLabel(line) ===
        departureLabel(tour.title + " " + formatDateOnly(tour.departureDate))
      );
    });

  if (!matches) {
    return [text];
  }

  return [
    lines.slice(0, start).join("\n").trim(),
    lines
      .slice(start + tours.length)
      .join("\n")
      .trim(),
  ];
}

const ReplyText = memo(function ReplyText({ text }: { text: string }) {
  return (
    <div className="space-y-2 leading-relaxed [&_li]:my-1 [&_li]:marker:text-primary/60 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:whitespace-pre-line [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold">
      <Markdown skipHtml allowedElements={allowedElements} unwrapDisallowed>
        {text}
      </Markdown>
    </div>
  );
});

export function AssistantMessage({
  reply,
  onConsult,
  onFollowUp,
  onNavigate,
  children,
}: TourActions & {
  reply: AssistantReply;
  onFollowUp?: (message: string) => void;
  children?: ReactNode;
}) {
  const t = useTranslations("Assistant");
  const [before, after] = splitAtDepartures(reply);
  const cards = [...reply.tours, ...reply.quotes];
  const prompts: ("compare" | "details" | "cheaper" | "changeDate")[] = [];

  if (cards.length > 1 && !reply.comparison) {
    prompts.push("compare");
  }
  if (cards.length === 1) {
    prompts.push("details");
  }
  if (
    reply.comparison?.items.some((item) => item.priceVnd != null) ||
    reply.quotes.length ||
    reply.tours.some((item) => item.fromPriceVnd != null)
  ) {
    prompts.push("cheaper");
  }
  if (reply.comparison || cards.some((item) => item.departureDate)) {
    prompts.push("changeDate");
  }

  return (
    <div className="flex items-start gap-2">
      <AssistantAvatar />
      <div className="min-w-0 flex-1 space-y-3 pt-1.5">
        {before && <ReplyText text={before} />}
        {reply.comparison && (
          <TourComparison
            items={reply.comparison.items}
            onNavigate={onNavigate}
          />
        )}
        <Suggestions
          tours={reply.tours}
          sources={reply.sources}
          quotes={reply.quotes}
          onConsult={onConsult}
          onNavigate={onNavigate}
        />
        {after && <ReplyText text={after} />}
        {reply.quotes.map((quote) => (
          <QuoteCard
            key={quote.departureId}
            quote={quote}
            onConsult={onConsult}
            onNavigate={onNavigate}
          />
        ))}
        {children}
        {onFollowUp && prompts.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {prompts.map((prompt) => (
              <Button
                key={prompt}
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full text-xs text-primary"
                onClick={() => {
                  const card = cards[0];

                  if (prompt === "details" && card && onConsult) {
                    onConsult(t("consultTour", { title: card.title }), {
                      slug: card.slug,
                      departureId: card.departureId,
                    });

                    return;
                  }

                  onFollowUp(t(`next.${prompt}`, { count: cards.length }));
                }}
              >
                {t(`next.${prompt}`, { count: cards.length })}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
