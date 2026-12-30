"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, Star } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { mediaUploadMaxBytes } from "@/features/media/media-file";
import { ReviewImages } from "@/features/public-site/components/review-images";
import { PublicButton } from "@/features/public-site/components/public-button";
import { usePublicPortalContainer } from "@/features/public-site/components/public-experience";
import { HttpError } from "@/lib/http";
import { useTourReviewMutation } from "../customer-bookings.queries";
import {
  TourReviewInputSchema,
  type CustomerBookingDetail,
} from "../customer-bookings.schema";

function ReviewForm({
  booking,
  userId,
  onClose,
}: {
  booking: CustomerBookingDetail;
  userId: string;
  onClose: () => void;
}) {
  const t = useTranslations("customerBookings.review");
  const { review } = booking;
  const submit = useTourReviewMutation(userId, booking.id);
  const [photos, setPhotos] = useState<
    { url: string; source: File | string }[]
  >(
    () =>
      review?.images?.map(({ url, mediaId }) => ({ url, source: mediaId })) ??
      [],
  );
  const previews = useRef(new Set<string>());
  const [photoError, setPhotoError] = useState<"imageLimit" | "invalidImage">();

  useEffect(() => {
    const urls = previews.current;

    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function addPhotos(files: File[]) {
    if (photos.length + files.length > 5) {
      setPhotoError("imageLimit");

      return;
    }
    if (
      files.some(
        (file) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          !file.size ||
          file.size > mediaUploadMaxBytes,
      )
    ) {
      setPhotoError("invalidImage");

      return;
    }

    const selected = files.map((source) => {
      const url = URL.createObjectURL(source);
      previews.current.add(url);

      return { url, source };
    });

    setPhotos([...photos, ...selected]);
    setPhotoError(undefined);
  }

  function removePhoto(index: number) {
    const { url } = photos[index];

    if (previews.current.delete(url)) {
      URL.revokeObjectURL(url);
    }

    setPhotos(photos.filter((_, i) => i !== index));
    setPhotoError(undefined);
  }

  const form = useForm({
    resolver: zodResolver(TourReviewInputSchema),
    defaultValues: {
      rating: review?.rating ?? 0,
      comment: review?.comment ?? "",
    },
  });
  const comment = useWatch({ control: form.control, name: "comment" });
  const { errors, isDirty } = form.formState;
  const dirty =
    isDirty ||
    photos.length !== (review?.images?.length ?? 0) ||
    photos.some(
      (photo, index) => photo.source !== review?.images?.[index]?.mediaId,
    );
  const { leave, dialog } = useDiscardChanges(dirty);

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={form.handleSubmit((input) =>
        submit.mutate(
          {
            mode: review ? "edit" : "create",
            input,
            photos: photos.map((photo) => photo.source),
          },
          { onSuccess: onClose },
        ),
      )}
    >
      {dialog}
      <fieldset disabled={submit.isPending}>
        <legend>{t("rating")} *</legend>
        <Controller
          name="rating"
          control={form.control}
          render={({ field }) => (
            <div className="-ms-2 flex">
              {[1, 2, 3, 4, 5].map((rating) => (
                <label
                  key={rating}
                  className="grid size-11 cursor-pointer place-items-center"
                >
                  <input
                    className="peer sr-only"
                    type="radio"
                    name={field.name}
                    ref={rating === 1 ? field.ref : undefined}
                    value={rating}
                    checked={field.value === rating}
                    onChange={() => field.onChange(rating)}
                    onBlur={field.onBlur}
                    required
                    aria-label={t("stars", { count: rating })}
                    aria-describedby={
                      errors.rating ? "review-rating-error" : undefined
                    }
                  />
                  <Star
                    aria-hidden="true"
                    className="size-7 text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4"
                    fill={field.value >= rating ? "currentColor" : "none"}
                  />
                </label>
              ))}
            </div>
          )}
        />
        {errors.rating && (
          <p
            id="review-rating-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {t("invalidRating")}
          </p>
        )}
      </fieldset>
      <label className="grid gap-2">
        <span className="flex flex-wrap justify-between gap-2">
          {t("comment")}
          <span className="text-sm text-muted-foreground">
            {Array.from(comment).length}/2000
          </span>
        </span>
        <Textarea
          {...form.register("comment")}
          rows={4}
          aria-invalid={!!errors.comment}
          disabled={submit.isPending}
        />
        {errors.comment && (
          <span role="alert" className="text-sm text-destructive">
            {t("tooLong")}
          </span>
        )}
      </label>
      <fieldset className="grid min-w-0 gap-3" disabled={submit.isPending}>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-disabled:cursor-default has-disabled:opacity-60 has-focus-visible:ring-2">
            <ImagePlus aria-hidden="true" className="size-4" />
            {t("addImages")} ({photos.length}/5)
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={photos.length >= 5}
              onChange={(event) => {
                addPhotos(Array.from(event.currentTarget.files ?? []));
                event.currentTarget.value = "";
              }}
            />
          </label>
          <span className="text-sm text-muted-foreground">
            {t("imageHint")}
          </span>
        </div>
        <ReviewImages images={photos} onRemove={removePhoto} />
        {photoError && (
          <p role="alert" className="text-sm text-destructive">
            {t(photoError)}
          </p>
        )}
      </fieldset>
      {submit.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t(
            submit.error instanceof HttpError && submit.error.status === 409
              ? "unavailable"
              : "error",
          )}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <PublicButton
          type="submit"
          disabled={submit.isPending}
          withArrow={false}
        >
          {t(submit.isPending ? "sending" : review ? "save" : "submit")}
        </PublicButton>
        {review && (
          <PublicButton
            type="button"
            variant="outline"
            withArrow={false}
            disabled={submit.isPending}
            onClick={() => leave(onClose)}
          >
            {t("cancel")}
          </PublicButton>
        )}
      </div>
    </form>
  );
}

export function CustomerBookingReview({
  booking,
  userId,
}: {
  booking: CustomerBookingDetail;
  userId: string;
}) {
  const t = useTranslations("customerBookings.review");
  const format = useFormatter();
  const { review } = booking;
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const remove = useTourReviewMutation(userId, booking.id);
  const portalContainer = usePublicPortalContainer();
  const canEdit = review?.status !== "suspended" && !review?.suspended;

  return (
    <Card id="review" className="scroll-mt-28">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h4 text-lg">{t(review ? "yours" : "action")}</h2>
        {review && (
          <StatusBadge
            tone={review.status === "public" ? "success" : "neutral"}
          >
            {t(review.status)}
          </StatusBadge>
        )}
      </CardHeader>
      <CardContent>
        {review?.moderationReason && (
          <div className="mb-4 grid gap-1 rounded-md bg-muted p-3 text-sm">
            <strong>{t("hideReason")}</strong>
            <p className="whitespace-pre-wrap wrap-anywhere">
              {review.moderationReason}
            </p>
            {canEdit && review.status === "hidden" && (
              <p>{t("editForReview")}</p>
            )}
          </div>
        )}
        {review && (mode !== "edit" || !canEdit) ? (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2" role="status">
              <Star
                aria-hidden="true"
                className="size-5 fill-primary text-primary"
              />
              <strong>{t("stars", { count: review.rating })}</strong>
              <time
                dateTime={review.createdAt}
                className="text-sm text-muted-foreground"
              >
                {format.dateTime(new Date(review.createdAt), {
                  dateStyle: "medium",
                  timeZone: "Asia/Ho_Chi_Minh",
                })}
              </time>
            </div>
            {review.comment && (
              <p className="whitespace-pre-wrap wrap-anywhere">
                {review.comment}
              </p>
            )}
            <ReviewImages images={review.images} />
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <PublicButton
                  type="button"
                  variant="outline"
                  withArrow={false}
                  disabled={remove.isPending}
                  onClick={() => setMode("edit")}
                >
                  {t("edit")}
                </PublicButton>
              )}
              <PublicButton
                type="button"
                variant="destructive"
                withArrow={false}
                disabled={remove.isPending}
                onClick={() => {
                  remove.reset();
                  setMode("delete");
                }}
              >
                {t("delete")}
              </PublicButton>
            </div>
            {remove.isError && (
              <p role="alert" className="text-sm text-destructive">
                {t("deleteError")}
              </p>
            )}
            {mode === "delete" && (
              <ConfirmDialog
                portalContainer={portalContainer}
                title={t("delete")}
                description={t("confirmDelete")}
                cancelLabel={t("cancel")}
                confirmLabel={t("delete")}
                confirmVariant="destructive"
                pending={remove.isPending}
                onCancel={() => setMode("view")}
                onConfirm={() =>
                  remove.mutate(
                    { mode: "delete" },
                    { onError: () => setMode("view") },
                  )
                }
              />
            )}
          </div>
        ) : (
          <ReviewForm
            key={review?.id ?? booking.id}
            booking={booking}
            userId={userId}
            onClose={() => setMode("view")}
          />
        )}
      </CardContent>
    </Card>
  );
}
