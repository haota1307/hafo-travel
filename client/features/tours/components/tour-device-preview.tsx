"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function TourDevicePreview({
  children,
  mobile,
  title,
  locale,
}: {
  children: ReactNode;
  mobile: boolean;
  title: string;
  locale: string;
}) {
  const [body, setBody] = useState<HTMLElement | null>(null);

  return (
    <div className="flex h-full min-h-0 justify-center bg-muted">
      <iframe
        title={title}
        srcDoc={
          '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>'
        }
        className={
          mobile
            ? "h-full w-[390px] max-w-full border-x bg-background"
            : "size-full border-0 bg-background"
        }
        onLoad={(event) => {
          const frame = event.currentTarget.contentDocument;

          if (!frame) {
            return;
          }

          frame.documentElement.lang = locale;

          for (const style of document.querySelectorAll(
            'style, link[rel="stylesheet"]',
          )) {
            frame.head.appendChild(style.cloneNode(true));
          }

          setBody(frame.body);
        }}
      />
      {body &&
        createPortal(
          <div
            className="public-site"
            onClickCapture={(event) => {
              const anchor = (event.target as Element).closest("a");

              if (anchor) {
                event.preventDefault();
                event.stopPropagation();

                if (
                  anchor.hash &&
                  anchor.getAttribute("href")?.startsWith("#")
                ) {
                  body.ownerDocument
                    .getElementById(anchor.hash.slice(1))
                    ?.scrollIntoView();
                }
              }
            }}
          >
            {children}
          </div>,
          body,
        )}
    </div>
  );
}
