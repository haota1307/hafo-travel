"use client";
import { useTranslations } from "next-intl";
import { useAvatarDraft } from "./profile-avatar";
import { ProfileSheetHeader } from "./profile-sheet-header";
import { Button } from "@/components/ui/button";
import {
  DashboardSheet,
  DashboardSheetBody,
} from "@/features/dashboard/components/dashboard-sheet";
import { useOwnProfile, useUpdateOwnProfile } from "../users.queries";
import { getUserErrorKey } from "../users-ui";
import { UserProfileForm } from "./user-forms";

export function OwnProfileSheet({
  actorId,
  onClose,
}: {
  actorId: string;
  onClose: () => void;
}) {
  const t = useTranslations("users");
  const detail = useOwnProfile(actorId);
  const avatar = useAvatarDraft();
  const update = useUpdateOwnProfile(actorId, avatar.file);

  return (
    <DashboardSheet onClose={onClose} pending={update.isPending}>
      <ProfileSheetHeader
        user={detail.data}
        editing
        preview={avatar.preview}
        onSelect={avatar.select}
        disabled={update.isPending}
      />
      <DashboardSheetBody>
        {detail.isPending && <p role="status">{t("loadingDetail")}</p>}
        {detail.isError && (
          <div>
            <p role="alert">{t(getUserErrorKey(detail.error))}</p>
            <Button variant="outline" onClick={() => detail.refetch()}>
              {t("retry")}
            </Button>
          </div>
        )}
        {detail.isSuccess && (
          <UserProfileForm
            actorId={actorId}
            hasAvatarChange={
              avatar.file === null
                ? Boolean(detail.data?.avatar)
                : Boolean(avatar.file)
            }
            user={detail.data}
            mutation={update}
            onDone={onClose}
          />
        )}
      </DashboardSheetBody>
    </DashboardSheet>
  );
}
