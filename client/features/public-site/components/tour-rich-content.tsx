import { Fragment } from "react";
import type { TourRichLine } from "@/features/tours/tours.schema";

export function tourRichHref(value: string) {
  if (
    value.length > 2048 ||
    Array.from(value).some((character) => {
      const code = character.charCodeAt(0);

      return code <= 32 || code === 127 || character === "\\";
    })
  ) {
    return undefined;
  }
  if (value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }
  if (/^https?:\/\//i.test(value) && URL.canParse(value)) {
    return value;
  }

  return undefined;
}

export function TourRichContent({ lines }: { lines: TourRichLine[] }) {
  const groups: TourRichLine[][] = [];

  for (const line of lines) {
    if (!line.runs.some(({ text }) => text.trim())) {
      continue;
    }

    const previous = groups.at(-1);

    if (
      (line.style === "bullet" || line.style === "number") &&
      previous?.[0].style === line.style
    ) {
      previous.push(line);
    } else {
      groups.push([line]);
    }
  }

  function renderRuns({ runs }: TourRichLine) {
    return runs.map(({ text, bold, italic, href }, index) => {
      const strong = bold ? <strong>{text}</strong> : text;
      const content = italic ? <em>{strong}</em> : strong;
      const link = href && tourRichHref(href);

      return link ? (
        <a key={index} href={link}>
          {content}
        </a>
      ) : (
        <Fragment key={index}>{content}</Fragment>
      );
    });
  }

  return (
    <div className="retreat-prose retreat-rich-content body-md-regular color-white-60">
      {groups.map((group, index) => {
        const [line] = group;

        if (line.style === "heading") {
          return <h3 key={index}>{renderRuns(line)}</h3>;
        }
        if (line.style === "paragraph") {
          return <p key={index}>{renderRuns(line)}</p>;
        }

        const List = line.style === "number" ? "ol" : "ul";

        return (
          <List key={index}>
            {group.map((item, itemIndex) => (
              <li key={itemIndex}>{renderRuns(item)}</li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
