import { useEffect, useRef, useState } from "react";
import { Trash2, Upload } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { mediaUploadMaxBytes } from "@/features/media/media-file";
import type { InternalUser } from "../users.schema";
import { getUserName } from "../users-ui";
import { ProfileAvatar } from "./profile-avatar";

export function useAvatarDraft() {
  const [draft, setDraft] = useState<{ file: File; preview: string } | null>();
  useEffect(
    () => () => {
      if (draft) {
        URL.revokeObjectURL(draft.preview);
      }
    },
    [draft],
  );

  return {
    file: draft === null ? null : draft?.file,
    preview: draft === null ? null : draft?.preview,
    select: (file: File | null) =>
      setDraft(file ? { file, preview: URL.createObjectURL(file) } : null),
    reset: () => setDraft(undefined),
  };
}

export function ProfileSheetHeader({
  user,
  editing,
  preview,
  onSelect,
  disabled,
}: {
  user?: InternalUser;
  editing: boolean;
  preview?: string | null;
  onSelect?: (file: File | null) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("users");
  const images = useTranslations("siteSettings.images");
  const locale = useLocale();
  const picker = useRef<HTMLInputElement>(null);
  const image = preview === null ? undefined : user?.avatar;
  const avatar = (
    <ProfileAvatar image={image} preview={preview ?? undefined} large />
  );

  function select(file?: File) {
    if (!file) {
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.add({ type: "error", title: images("invalidType") });

      return;
    }
    if (file.size < 1 || file.size > mediaUploadMaxBytes) {
      toast.add({ type: "error", title: images("invalidSize") });

      return;
    }

    onSelect?.(file);
  }

  return (
    <SheetHeader className="flex-row items-center gap-3 border-b p-5 pe-12">
      {onSelect && user ? (
        <div className="group/avatar relative shrink-0">
          <button
            type="button"
            disabled={disabled}
            aria-label={t("changeAvatar")}
            title={t("changeAvatar") + " · " + images("requirements")}
            onClick={() => picker.current?.click()}
            className="group relative shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-wait"
          >
            {avatar}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
            >
              <Upload className="size-5" />
            </span>
          </button>
          {(image || preview) && (
            <button
              type="button"
              disabled={disabled}
              aria-label={t("removeAvatar")}
              title={t("removeAvatar")}
              onClick={() => onSelect(null)}
              className="absolute -end-1 -bottom-1 grid size-7 place-items-center rounded-full border bg-background text-destructive opacity-0 shadow-sm transition-opacity group-hover/avatar:opacity-100 group-focus-within/avatar:opacity-100 focus-visible:outline-2 focus-visible:outline-ring [@media(hover:none)]:opacity-100"
            >
              <Trash2 className="size-4" />
            </button>
          )}
          <input
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            ref={picker}
            onChange={(event) => {
              select(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </div>
      ) : (
        avatar
      )}
      <div className="grid min-w-0 gap-1">
        <SheetDescription>
          {t(editing ? "editProfile" : "detail")}
        </SheetDescription>
        <SheetTitle className="break-words text-xl font-semibold">
          {user ? getUserName(user, locale) : t("account")}
        </SheetTitle>
      </div>
    </SheetHeader>
  );
}
