import Image from "next/image";
import {
  WebsiteContentCanvasBlock,
  type WebsiteContentEditing,
} from "./website-content-canvas-controls";
import type { ReactNode } from "react";
import { PublicContentText } from "@/features/public-site/components/public-content-text";
import { Link } from "@/i18n/navigation";
import type { ContentBlock, ContentData } from "../website-content.schema";

type Props = {
  page: ContentData;
  links: Record<string, string>;
  slots?: Record<string, (block: ContentBlock) => ReactNode>;
  editing?: WebsiteContentEditing;
};

function ContentLinks({
  block,
  links,
}: {
  block: ContentBlock;
  links: Props["links"];
}) {
  if (!block.links.length) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-4">
      {block.links.map((link, index) => {
        const href = link.pageId ? links[link.pageId] : link.href;

        if (!href) {
          return <span key={index}>{link.label}</span>;
        }

        return link.pageId ? (
          <Link key={index} href={href} className="link">
            {link.label}
          </Link>
        ) : (
          <a key={index} href={href} className="link">
            {link.label}
          </a>
        );
      })}
    </div>
  );
}

export function WebsiteContentRenderer({
  page,
  links,
  slots = {},
  editing,
}: Props) {
  return (
    <>
      {page.blocks
        .filter((block) => editing || !block.hidden)
        .map((block) => {
          const slot = slots[block.type];

          if (slot) {
            return (
              <WebsiteContentCanvasBlock
                key={block.id}
                block={block}
                editing={editing}
              >
                <div>
                  {slot(block)}
                  {block.links.length > 0 && (
                    <div className="padding-global py-4">
                      <div className="container">
                        <ContentLinks block={block} links={links} />
                      </div>
                    </div>
                  )}
                </div>
              </WebsiteContentCanvasBlock>
            );
          }

          return (
            <WebsiteContentCanvasBlock
              key={block.id}
              block={block}
              editing={editing}
            >
              <section className="padding-global py-12">
                <div className="container space-y-6">
                  <div
                    className={
                      block.type === "image-text" &&
                      block.image &&
                      (block.title || block.text)
                        ? "grid items-center gap-6 md:grid-cols-2"
                        : "space-y-6"
                    }
                  >
                    {(editing || block.title || block.text) && (
                      <div className="space-y-4">
                        {(editing || block.title) && (
                          <h2 className="h2">
                            <PublicContentText field="title">
                              {block.title}
                            </PublicContentText>
                          </h2>
                        )}
                        {(editing || block.text) && (
                          <div className="body-lg whitespace-pre-line">
                            <PublicContentText field="text">
                              {block.text}
                            </PublicContentText>
                          </div>
                        )}
                      </div>
                    )}
                    {block.image && (
                      <Image
                        src={block.image}
                        width={1600}
                        height={900}
                        unoptimized
                        alt={block.fields.alt || ""}
                        className="max-w-full"
                      />
                    )}
                  </div>
                  {block.items.length > 0 && (
                    <div className="grid gap-6 md:grid-cols-3">
                      {block.items.map((item, index) => (
                        <div key={index}>
                          {item.image && (
                            <Image
                              src={item.image}
                              width={1600}
                              height={900}
                              unoptimized
                              alt={item.alt || ""}
                              className="max-w-full"
                            />
                          )}
                          {item.title && <h3>{item.title}</h3>}
                          {item.text && (
                            <p className="whitespace-pre-line">{item.text}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <ContentLinks block={block} links={links} />
                </div>
              </section>
            </WebsiteContentCanvasBlock>
          );
        })}
    </>
  );
}
