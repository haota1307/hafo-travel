"use client";

import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { FileText } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export function useImagePreview(container: HTMLElement | null) {
  const [image, setImage] = useState<{ href: string; name: string }>();

  return {
    openImage: setImage,
    dialog: image && (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) {
            setImage(undefined);
          }
        }}
      >
        <DialogContent
          forceOverlay
          portalContainer={container}
          className="max-h-[95dvh] grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-3 sm:max-w-[min(92vw,64rem)]"
        >
          <DialogTitle className="truncate pe-8">{image.name}</DialogTitle>
          <div className="relative h-[75dvh] max-h-full">
            <Image
              unoptimized
              fill
              src={image.href}
              alt={image.name}
              className="object-contain object-center"
            />
          </div>
        </DialogContent>
      </Dialog>
    ),
  };
}

export function FilePreviewLink({
  href,
  name,
  mimeType,
  label,
  openImage,
}: {
  href: string;
  name: string;
  mimeType: string;
  label?: string;
  openImage: (image: { href: string; name: string }) => void;
}) {
  const isImage = mimeType.startsWith("image/");
  const className =
    "flex w-full min-w-0 items-center gap-2 text-start font-medium hover:text-table-action focus-visible:text-table-action";
  const content = (
    <>
      {isImage ? (
        <Image
          unoptimized
          src={href}
          alt=""
          width={36}
          height={36}
          className="size-9 shrink-0 rounded-md border object-cover"
        />
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
          <FileText className="size-5" aria-hidden />
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate">{name}</span>
        {label && (
          <span className="block text-xs font-normal text-muted-foreground">
            {label}
          </span>
        )}
      </span>
    </>
  );

  const trigger = isImage ? (
    <button
      type="button"
      className={className}
      aria-haspopup="dialog"
      onClick={() => openImage({ href, name })}
    >
      {content}
    </button>
  ) : (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {content}
    </a>
  );

  return <LabeledTooltip label={name}>{trigger}</LabeledTooltip>;
}
