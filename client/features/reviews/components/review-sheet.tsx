"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import {
  SheetCancelButton,
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { dashboardPath } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { ReviewImages } from "@/features/public-site/components/review-images";
import { Link } from "@/i18n/navigation";
import { formatDateTime } from "@/lib/format-date-time";
import { useReviewAction } from "../reviews.queries";
import {
  ReviewActionFormSchema,
  type Review,
  type ReviewActionForm,
  type ReviewModeration,
} from "../reviews.schema";

export function ReviewStatus({ status }: { status: Review["status"] }) {
  const t = useTranslations("reviews");

  return (
    <StatusBadge tone={status === "public" ? "success" : "warning"}>
      {t(status)}
    </StatusBadge>
  );
}

export function ReviewSheet({
  review,
  permissions,
  onClose,
}: {
  review: Review;
  permissions: string[];
  onClose: () => void;
}) {
  const t = useTranslations("reviews");
  const dashboard = useTranslations("dashboard");
  const bookings = usePagePermissions("bookings", permissions);
  const access = usePagePermissions("reviews", permissions);
  const [action, setAction] = useState<"reply" | ReviewModeration["action"]>();
  const mutation = useReviewAction(review.id);
  const {
    register,
    handleSubmit,
    reset,
    formState: { isDirty, errors },
  } = useForm<ReviewActionForm>({
    resolver: zodResolver(ReviewActionFormSchema),
    defaultValues: { text: "" },
  });
  const canReply = access.can("review.reply") && !review.reply;
  const canModerate = access.can("review.moderate");
  const moderated =
    review.status === "hidden" || review.status === "pending_review";
  const replying = action === "reply";

  function closeForm() {
    reset();
    mutation.reset();
    setAction(undefined);
  }

  return (
    <DashboardSheet onClose={onClose} pending={mutation.isPending}>
      <DashboardSheetHeader
        description={dashboard("nav.reviews")}
        title={review.authorName || t("unknownAuthor")}
        badge={<ReviewStatus status={review.status} />}
      />
      <DashboardSheetBody>
        <DetailList
          items={[
            { label: t("tour"), value: review.tourTitle },
            {
              label: t("booking"),
              value: bookings.canViewDetails ? (
                <Link
                  className="hover:text-table-action focus-visible:text-table-action"
                  href={dashboardPath("bookings", review.bookingId)}
                >
                  {review.bookingCode}
                </Link>
              ) : (
                review.bookingCode
              ),
            },
            { label: t("rating"), value: t("stars", { count: review.rating }) },
            { label: t("createdAt"), value: formatDateTime(review.createdAt) },
          ]}
        />
        <div className="grid gap-2">
          <h3 className="font-medium">{t("comment")}</h3>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
            {review.comment || "—"}
          </p>
          <ReviewImages images={review.images} />
        </div>
        {review.reply && (
          <div className="grid gap-2">
            <h3 className="font-medium">{t("organizerReply")}</h3>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {review.reply}
            </p>
          </div>
        )}
        {review.moderationReason && (
          <div className="grid gap-2">
            <h3 className="font-medium">
              {t(moderated ? "hideReason" : "restoreReason")}
            </h3>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {review.moderationReason}
            </p>
          </div>
        )}
        {action && (
          <form
            className="flex grow flex-col gap-4"
            noValidate
            onSubmit={handleSubmit(({ text }) =>
              mutation.mutate(
                action === "reply" ? { reply: text } : { action, reason: text },
                { onSuccess: closeForm },
              ),
            )}
          >
            <SheetDraft dirty={isDirty} />
            <Field data-invalid={!!errors.text}>
              <FieldLabel htmlFor="review-action">
                {t(
                  replying
                    ? "organizerReply"
                    : action === "hide"
                      ? "hideReason"
                      : "restoreReason",
                )}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
              <Textarea
                id="review-action"
                autoFocus
                required
                aria-invalid={!!errors.text}
                disabled={mutation.isPending}
                {...register("text")}
              />
              {errors.text && (
                <FieldError>
                  {t(replying ? "replyRequired" : "reasonRequired")}
                </FieldError>
              )}
            </Field>
            {mutation.isError && (
              <p role="alert" className="text-sm text-destructive">
                {t(replying ? "replyFailed" : "moderationFailed")}
              </p>
            )}
            <DashboardSheetFooter>
              <SheetCancelButton
                type="button"
                variant="outline"
                disabled={mutation.isPending}
                onClick={closeForm}
              >
                {dashboard("cancelEdit")}
              </SheetCancelButton>
              <Button
                type="submit"
                variant={action === "hide" ? "destructive" : "default"}
                disabled={mutation.isPending}
              >
                {t(replying ? "sendReply" : action)}
              </Button>
            </DashboardSheetFooter>
          </form>
        )}
      </DashboardSheetBody>
      {!action && (
        <DashboardSheetFooter
          onClose={onClose}
          start={
            canModerate &&
            review.status !== "hidden" && (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setAction("hide")}
              >
                {t("hide")}
              </Button>
            )
          }
        >
          {canReply && (
            <Button type="button" onClick={() => setAction("reply")}>
              {t("reply")}
            </Button>
          )}
          {canModerate && moderated && (
            <Button type="button" onClick={() => setAction("restore")}>
              {t("restore")}
            </Button>
          )}
        </DashboardSheetFooter>
      )}
    </DashboardSheet>
  );
}
