"use client";

import { useLayoutEffect, useRef, useState } from "react";
import {
  Bold,
  Heading,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Unlink,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TourRichLine } from "@/features/tours/tours.schema";
import { tourRichHref } from "./tour-rich-content";

type Run = TourRichLine["runs"][number];

const emptyLine: TourRichLine = { style: "paragraph", runs: [] };

const lineStyles = [
  { style: "paragraph", label: "tourParagraph", icon: Pilcrow },
  { style: "heading", label: "tourHeading", icon: Heading },
  { style: "bullet", label: "tourBulletList", icon: List },
  { style: "number", label: "tourNumberedList", icon: ListOrdered },
] as const;

function runLength(runs: Run[]) {
  return runs.reduce((length, run) => length + run.text.length, 0);
}

function appendRun(runs: Run[], run: Run) {
  if (!run.text) {
    return;
  }

  const last = runs.at(-1);

  if (
    last &&
    last.bold === run.bold &&
    last.italic === run.italic &&
    last.href === run.href &&
    last.text.length + run.text.length <= 4000
  ) {
    last.text += run.text;
  } else {
    for (let index = 0; index < run.text.length; index += 4000) {
      runs.push({ ...run, text: run.text.slice(index, index + 4000) });
    }
  }
}

function readRuns(field: HTMLElement) {
  const runs: Run[] = [];

  function read(node: Node, marks: Omit<Run, "text">) {
    if (node.nodeType === Node.TEXT_NODE) {
      appendRun(runs, {
        ...marks,
        text: (node.textContent ?? "").replace(/\u00a0/g, " "),
      });
    } else if (node instanceof HTMLElement) {
      const next = {
        bold: node.dataset.bold === "true" || marks.bold,
        italic: node.dataset.italic === "true" || marks.italic,
        href: node.dataset.href || marks.href,
      };

      for (const child of node.childNodes) {
        read(child, next);
      }
    }
  }

  for (const child of field.childNodes) {
    read(child, { bold: false, italic: false, href: "" });
  }

  return runs;
}

function writeRuns(field: HTMLElement, runs: Run[]) {
  const nodes = runs.map(({ text, bold, italic, href }) => {
    const span = document.createElement("span");
    span.textContent = text;

    if (bold) {
      span.dataset.bold = "true";
    }
    if (italic) {
      span.dataset.italic = "true";
    }
    if (href) {
      span.dataset.href = href;
    }

    return span;
  });

  field.replaceChildren(...nodes);
}

function readSelection(field: HTMLElement) {
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;

  if (!range || !field.contains(range.commonAncestorContainer)) {
    return;
  }

  const start = document.createRange();
  start.selectNodeContents(field);
  start.setEnd(range.startContainer, range.startOffset);

  return {
    start: start.toString().length,
    end: start.toString().length + range.toString().length,
  };
}

function selectText(field: HTMLElement, start: number, end = start) {
  const range = document.createRange();
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
  const selection = window.getSelection();
  let offset = 0;
  let startPlaced = false;
  let node = walker.nextNode();

  for (; node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;

    if (!startPlaced && start <= offset + length) {
      range.setStart(node, start - offset);
      startPlaced = true;
    }
    if (end <= offset + length) {
      range.setEnd(node, end - offset);
      break;
    }

    offset += length;
  }

  if (!node) {
    range.selectNodeContents(field);
    range.collapse(false);
  }

  field.focus();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function sliceRuns(runs: Run[], start: number, end = Infinity) {
  const sliced: Run[] = [];
  let offset = 0;

  for (const run of runs) {
    const from = Math.max(0, start - offset);
    const to = Math.min(run.text.length, end - offset);

    if (from < to) {
      appendRun(sliced, { ...run, text: run.text.slice(from, to) });
    }

    offset += run.text.length;
  }

  return sliced;
}

export function TourRichEditor({
  lines,
  onChange,
}: {
  lines: TourRichLine[];
  onChange: (lines: TourRichLine[]) => void;
}) {
  const t = useTranslations("publicSite");
  const fields = useRef<(HTMLDivElement | null)[]>([]);
  const selected = useRef<{ index: number; start: number; end: number }>(null);
  const pendingFocus = useRef<{ index: number; start: number; end?: number }>(
    null,
  );
  const [active, setActive] = useState(0);
  const [link, setLink] = useState<string>();
  const rows = lines.length ? lines : [emptyLine];
  const activeIndex = Math.min(active, rows.length - 1);

  useLayoutEffect(() => {
    for (const [index, line] of rows.entries()) {
      const field = fields.current[index];

      if (
        field &&
        JSON.stringify(readRuns(field)) !== JSON.stringify(line.runs)
      ) {
        const selection = readSelection(field);
        writeRuns(field, line.runs);

        if (selection) {
          selectText(field, selection.start, selection.end);
        }
      }
    }

    const focus = pendingFocus.current;
    const field = focus && fields.current[focus.index];

    if (focus && field) {
      pendingFocus.current = null;
      selectText(field, focus.start, focus.end);
    }
  });

  function edit(next: TourRichLine[]) {
    if (
      next.some((line) => line.runs.length > 40) ||
      next.reduce((length, line) => length + runLength(line.runs), 0) > 20000
    ) {
      return false;
    }

    onChange(next);

    return true;
  }

  function changeLine(index: number, line: TourRichLine) {
    return edit(rows.map((row, rowIndex) => (rowIndex === index ? line : row)));
  }

  function updateText(index: number, field: HTMLDivElement) {
    if (!changeLine(index, { ...rows[index], runs: readRuns(field) })) {
      writeRuns(field, rows[index].runs);
      selectText(field, runLength(rows[index].runs));
    }
  }

  function paste(index: number, field: HTMLDivElement, plainText: string) {
    const range = readSelection(field);
    const pasted = plainText
      .slice(0, 20000)
      .replace(/\r\n?/g, "\n")
      .split("\n");

    if (!range || rows.length + pasted.length - 1 > 100) {
      return;
    }

    const line = rows[index];
    const before = sliceRuns(line.runs, 0, range.start);
    const after = sliceRuns(line.runs, range.end);
    const inserted = pasted.map((text, position): TourRichLine => {
      const runs: Run[] = [];

      if (position === 0) {
        for (const run of before) {
          appendRun(runs, run);
        }
      }

      appendRun(runs, { bold: false, italic: false, href: "", text });

      if (position === pasted.length - 1) {
        for (const run of after) {
          appendRun(runs, run);
        }
      }

      return {
        runs,
        style:
          line.style === "heading" && position > 0 ? "paragraph" : line.style,
      };
    });

    if (
      edit([...rows.slice(0, index), ...inserted, ...rows.slice(index + 1)])
    ) {
      pendingFocus.current = {
        index: index + inserted.length - 1,
        start:
          (pasted.at(-1)?.length ?? 0) +
          (pasted.length === 1 ? range.start : 0),
      };
    }
  }

  function format(mark: "bold" | "italic" | "href", href?: string) {
    const index = selected.current?.index ?? activeIndex;
    const line = rows[index];

    if (!line) {
      return;
    }

    const selection = selected.current;
    const range =
      selection && selection.start !== selection.end
        ? selection
        : { start: 0, end: runLength(line.runs) };
    const middle = sliceRuns(line.runs, range.start, range.end);

    if (!middle.length) {
      return;
    }

    const marks: Partial<Run> =
      mark === "href"
        ? { href: href ?? "" }
        : { [mark]: !middle.every((run) => run[mark]) };
    const runs: Run[] = [];

    for (const run of sliceRuns(line.runs, 0, range.start)) {
      appendRun(runs, run);
    }

    for (const run of middle) {
      appendRun(runs, { ...run, ...marks });
    }

    for (const run of sliceRuns(line.runs, range.end)) {
      appendRun(runs, run);
    }

    if (changeLine(index, { ...line, runs })) {
      pendingFocus.current = { index, start: range.start, end: range.end };
    }
  }

  return (
    <div className="tour-rich-editor">
      <div
        role="group"
        aria-label={t("tourBlockFormatting")}
        className="tour-rich-toolbar"
      >
        {lineStyles.map(({ style, label, icon: Icon }) => (
          <Button
            key={style}
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-pressed={rows[activeIndex].style === style}
            aria-label={t(label)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() =>
              changeLine(activeIndex, { ...rows[activeIndex], style })
            }
          >
            <Icon aria-hidden="true" />
          </Button>
        ))}
        {(
          [
            { mark: "bold", label: "tourBold", icon: Bold },
            { mark: "italic", label: "tourItalic", icon: Italic },
          ] as const
        ).map(({ mark, label, icon: Icon }) => (
          <Button
            key={mark}
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={t(label)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => format(mark)}
          >
            <Icon aria-hidden="true" />
          </Button>
        ))}
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={t("tourLink")}
          aria-expanded={link !== undefined}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setLink(link === undefined ? "" : undefined)}
        >
          <Link2 aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={t("tourRemoveLink")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => format("href")}
        >
          <Unlink aria-hidden="true" />
        </Button>
        {link !== undefined && (
          <div className="tour-rich-link">
            <Input
              aria-label={t("tourLinkPlaceholder")}
              placeholder={t("tourLinkPlaceholder")}
              maxLength={2048}
              value={link}
              onChange={(event) => setLink(event.currentTarget.value)}
            />
            <Button
              type="button"
              size="xs"
              disabled={!tourRichHref(link.trim())}
              onClick={() => {
                const href = tourRichHref(link.trim());

                if (href) {
                  format("href", href);
                  setLink(undefined);
                }
              }}
            >
              {t("tourApplyLink")}
            </Button>
          </div>
        )}
      </div>
      <div className="tour-rich-lines">
        {rows.map((line, index) => (
          <div className="tour-rich-line" key={index} data-style={line.style}>
            <div
              ref={(node) => {
                fields.current[index] = node;
              }}
              role="textbox"
              tabIndex={0}
              aria-label={t("editTourText")}
              className="tour-rich-field"
              contentEditable
              suppressContentEditableWarning
              onFocus={(event) => {
                setActive(index);
                selected.current = {
                  index,
                  ...(readSelection(event.currentTarget) ?? {
                    start: 0,
                    end: 0,
                  }),
                };
              }}
              onSelect={(event) => {
                const range = readSelection(event.currentTarget);

                if (range) {
                  selected.current = { index, ...range };
                }
              }}
              onInput={(event) => updateText(index, event.currentTarget)}
              onPaste={(event) => {
                event.preventDefault();
                paste(
                  index,
                  event.currentTarget,
                  event.clipboardData.getData("text/plain"),
                );
              }}
              onDrop={(event) => event.preventDefault()}
              onKeyDown={(event) => {
                if (
                  event.nativeEvent.isComposing ||
                  (event.key !== "Enter" && event.key !== "Backspace")
                ) {
                  return;
                }

                const range = readSelection(event.currentTarget);

                if (!range) {
                  return;
                }

                if (event.key === "Enter") {
                  event.preventDefault();

                  if (
                    rows.length < 100 &&
                    edit([
                      ...rows.slice(0, index),
                      { ...line, runs: sliceRuns(line.runs, 0, range.start) },
                      {
                        style:
                          line.style === "heading" ? "paragraph" : line.style,
                        runs: sliceRuns(line.runs, range.end),
                      },
                      ...rows.slice(index + 1),
                    ])
                  ) {
                    pendingFocus.current = { index: index + 1, start: 0 };
                  }
                } else if (index > 0 && range.start === 0 && range.end === 0) {
                  event.preventDefault();
                  const previous = rows[index - 1];
                  const runs: Run[] = [];

                  for (const run of [...previous.runs, ...line.runs]) {
                    appendRun(runs, run);
                  }

                  if (
                    edit([
                      ...rows.slice(0, index - 1),
                      { ...previous, runs },
                      ...rows.slice(index + 1),
                    ])
                  ) {
                    pendingFocus.current = {
                      index: index - 1,
                      start: runLength(previous.runs),
                    };
                  }
                }
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
