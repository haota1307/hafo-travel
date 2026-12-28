import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import {
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { useRef } from "react";
import { Trash2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import type { InternalUser } from "../users.schema";
import { getUserName } from "../users-ui";
import { avatarImageTypes, ProfileAvatar } from "./profile-avatar";

export function ProfileSheetHeader({
  user,
  editing,
  preview,
  onSelect,
  disabled,
  description,
  badge,
}: {
  user?: InternalUser;
  editing: boolean;
  preview?: string | null;
  onSelect?: (file: File | null) => void;
  disabled?: boolean;
  description?: string;
  badge?: React.ReactNode;
}) {
  const t = useTranslations("users");
  const images = useTranslations("siteSettings.images");
  const picker = useRef<HTMLInputElement>(null);
  const image = preview === null ? undefined : user?.avatar;
  const avatar = (
    <ProfileAvatar image={image} preview={preview ?? undefined} large />
  );

  return (
    <SheetHeader className="flex-row items-center gap-3 border-b p-5 pe-12">
      {onSelect && user ? (
        <div className="group/avatar relative shrink-0">
          <LabeledTooltip
            label={t("changeAvatar") + " · " + images("requirements")}
          >
            <button
              type="button"
              disabled={disabled}
              aria-label={t("changeAvatar")}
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
          </LabeledTooltip>
          {(image || preview) && (
            <LabeledTooltip label={t("removeAvatar")}>
              <button
                type="button"
                disabled={disabled}
                aria-label={t("removeAvatar")}
                onClick={() => onSelect(null)}
                className="absolute -end-1 -bottom-1 grid size-7 place-items-center rounded-full border bg-background text-destructive opacity-0 shadow-sm transition-opacity group-hover/avatar:opacity-100 group-focus-within/avatar:opacity-100 focus-visible:outline-2 focus-visible:outline-ring [@media(hover:none)]:opacity-100"
              >
                <Trash2 className="size-4" />
              </button>
            </LabeledTooltip>
          )}
          <input
            hidden
            type="file"
            accept={avatarImageTypes.join(",")}
            ref={picker}
            onChange={(event) => {
              const file = event.target.files?.[0];

              if (file) {
                onSelect(file);
              }

              event.target.value = "";
            }}
          />
        </div>
      ) : (
        avatar
      )}
      <div className="grid min-w-0 gap-1">
        <SheetDescription>
          {description ?? t(editing ? "editProfile" : "detail")}
        </SheetDescription>
        <SheetTitle className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {user ? getUserName(user) : t("account")}
          </span>
          {badge}
        </SheetTitle>
      </div>
    </SheetHeader>
  );
}
