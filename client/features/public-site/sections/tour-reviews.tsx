"use client";

import { BadgeCheck, Star, UserRound } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { ReviewImages } from "../components/review-images";
import { publicSiteConfig } from "../site.config";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { usePublicTourReviews } from "@/features/tours/tours.queries";
import {
  PublicReviewSortSchema,
  type PublicReviewFilters,
  type PublicTourReviews,
} from "@/features/tours/tours.schema";
import { PublicButton } from "../components/public-button";

const ratings = [5, 4, 3, 2, 1];

function ReviewSummary({ summary }: { summary: PublicTourReviews["summary"] }) {
  const t = useTranslations("publicSite.tourReviews");
  const format = useFormatter();

  if (!summary.total || !summary.average) {
    return <p className="body-md color-white-60">{t("empty")}</p>;
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="text-4xl font-medium tabular-nums">
          {format.number(summary.average, { maximumFractionDigits: 1 })}
          <span className="text-xl text-muted-foreground">/5</span>
        </span>
        <span>{t("total", { count: summary.total })}</span>
      </div>
      <ul className="grid gap-2 text-sm tabular-nums">
        {ratings.map((rating) => {
          const count = summary.distribution[rating - 1];

          return (
            <li key={rating} className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                {rating}
                <Star
                  className="size-4 fill-current text-primary"
                  aria-hidden="true"
                />
              </span>
              <span className="h-2 grow overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${(100 * count) / summary.total}%` }}
                />
              </span>
              <span className="min-w-6 text-right">{count}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function GuestReview({
  review,
  organizer,
}: {
  review: PublicTourReviews["items"][number];
  organizer: string;
}) {
  const t = useTranslations("publicSite.tourReviews");
  const format = useFormatter();

  return (
    <article className="grid gap-3 border-t py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar size="lg">
            {review.avatarUrl && <AvatarImage src={review.avatarUrl} alt="" />}
            <AvatarFallback>
              <UserRound className="size-5" />
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="font-medium wrap-anywhere">
              {review.authorName || t("guest")}
            </p>
            <p className="flex items-center gap-1 text-sm text-primary">
              <BadgeCheck className="size-4 shrink-0" aria-hidden="true" />
              {t("verified")}
            </p>
          </div>
        </div>
        <time
          dateTime={review.createdAt}
          className="text-sm text-muted-foreground"
        >
          {format.dateTime(new Date(review.createdAt), {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </time>
      </header>
      <div
        role="img"
        aria-label={t("stars", { count: review.rating })}
        className="flex gap-1 text-primary"
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            aria-hidden="true"
            className="size-4"
            fill={star <= review.rating ? "currentColor" : "none"}
          />
        ))}
      </div>
      {review.comment && (
        <p className="body-md-regular wrap-anywhere whitespace-pre-wrap">
          {review.comment}
        </p>
      )}
      <ReviewImages images={review.images} />
      {review.reply && (
        <div className="ms-4 grid gap-2 border-s-2 border-primary/30 ps-4">
          <p className="font-medium wrap-anywhere text-primary">
            {t("replyFrom", { organizer })}
          </p>
          <p className="body-md-regular wrap-anywhere whitespace-pre-wrap">
            {review.reply}
          </p>
        </div>
      )}
    </article>
  );
}

export function TourReviews({
  slug,
  organizer = publicSiteConfig.name,
}: {
  slug: string;
  organizer?: string;
}) {
  const t = useTranslations("publicSite.tourReviews");
  const locale = useLocale();
  const [hasImages, setHasImages] = useState(false);
  const [rating, setRating] = useState<number>();
  const [sort, setSort] = useState<PublicReviewFilters["sort"]>("newest");
  const query = usePublicTourReviews(slug, locale, {
    rating,
    sort,
    hasImages: hasImages || undefined,
  });
  const summary = query.data?.pages.at(-1)?.summary;
  const reviews = new Map(
    query.data?.pages.flatMap((page) =>
      page.items.map((item) => [item.id, item] as const),
    ),
  );

  return (
    <section
      className="container pb-16 md:pb-20"
      aria-labelledby="tour-reviews-title"
    >
      <div className="grid gap-8 border-t pt-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <div className="grid content-start gap-6">
          <h2 id="tour-reviews-title" className="h2 mobile-h3">
            {t("title")}
          </h2>
          {summary && <ReviewSummary summary={summary} />}
        </div>
        <div className="min-w-0">
          {summary?.total !== 0 && (
            <div className="mb-5 flex flex-wrap gap-3">
              <NativeSelect
                aria-label={t("rating")}
                value={rating ?? ""}
                onChange={(event) =>
                  setRating(Number(event.target.value) || undefined)
                }
              >
                <NativeSelectOption value="">{t("all")}</NativeSelectOption>
                {ratings.map((count) => (
                  <NativeSelectOption key={count} value={count}>
                    {t("stars", { count })}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <NativeSelect
                aria-label={t("sort")}
                value={sort}
                onChange={(event) =>
                  setSort(PublicReviewSortSchema.parse(event.target.value))
                }
              >
                {PublicReviewSortSchema.options.map((value) => (
                  <NativeSelectOption key={value} value={value}>
                    {t(value)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox checked={hasImages} onCheckedChange={setHasImages} />
                {t("hasImages")}
              </label>
            </div>
          )}
          {query.isPending && <p role="status">{t("loading")}</p>}
          {summary && summary.total > 0 && !reviews.size && (
            <p role="status">{t("noMatches")}</p>
          )}
          {Array.from(reviews.values(), (review) => (
            <GuestReview
              key={review.id}
              review={review}
              organizer={organizer}
            />
          ))}
          {query.isError && (
            <div className="flex flex-wrap items-center gap-3" role="alert">
              {t("error")}
              <PublicButton
                variant="secondary"
                withArrow={false}
                onClick={() =>
                  query.isFetchNextPageError
                    ? query.fetchNextPage()
                    : query.refetch()
                }
              >
                {t("retry")}
              </PublicButton>
            </div>
          )}
          {query.hasNextPage && !query.isError && (
            <PublicButton
              variant="secondary"
              withArrow={false}
              disabled={query.isFetching}
              onClick={() => query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? t("loading") : t("more")}
            </PublicButton>
          )}
        </div>
      </div>
    </section>
  );
}
