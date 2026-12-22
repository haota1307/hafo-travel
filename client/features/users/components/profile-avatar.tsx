"use client";

import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { toast } from "@/components/ui/toast";
import { mediaUploadMaxBytes } from "@/features/media/media-file";
import type { MediaImage } from "@/features/media/media.schema";

export const avatarImageTypes = ["image/jpeg", "image/png", "image/webp"];

export function useAvatarDraft() {
  const images = useTranslations("siteSettings.images");
  const [draft, setDraft] = useState<{ file: File; preview: string } | null>();

  useEffect(
    () => () => {
      if (draft) {
        URL.revokeObjectURL(draft.preview);
      }
    },
    [draft],
  );

  function select(file: File | null) {
    if (file && !avatarImageTypes.includes(file.type)) {
      toast.add({ type: "error", title: images("invalidType") });

      return;
    }
    if (file && (file.size < 1 || file.size > mediaUploadMaxBytes)) {
      toast.add({ type: "error", title: images("invalidSize") });

      return;
    }

    setDraft(file ? { file, preview: URL.createObjectURL(file) } : null);
  }

  return {
    file: draft === null ? null : draft?.file,
    preview: draft === null ? null : draft?.preview,
    select,
    reset: () => setDraft(undefined),
  };
}

export function ProfileAvatar({
  image,
  preview,
  large = false,
}: {
  image?: MediaImage;
  preview?: string;
  large?: boolean;
}) {
  return (
    <Avatar className={large ? "size-16" : "size-8"}>
      {(preview || image) && (
        <AvatarImage
          key={preview ?? image?.url}
          src={preview ?? image?.url}
          alt=""
          className="object-cover"
        />
      )}
      <AvatarFallback className="bg-accent text-accent-foreground">
        <UserRound className={large ? "size-8" : "size-5"} />
      </AvatarFallback>
    </Avatar>
  );
}
