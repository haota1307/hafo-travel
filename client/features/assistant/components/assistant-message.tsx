import { memo, type ReactNode } from "react";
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
  onNavigate,
  children,
}: TourActions & {
  reply: AssistantReply;
  children?: ReactNode;
}) {
  const [before, after] = splitAtDepartures(reply);

  return (
    <div className="flex items-start gap-2">
      <AssistantAvatar />
      <div className="min-w-0 flex-1 space-y-3 pt-1.5">
        {before && <ReplyText text={before} />}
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
      </div>
    </div>
  );
}
