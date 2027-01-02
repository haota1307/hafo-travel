"use client";

import { useState } from "react";
import { Autocomplete } from "@base-ui/react/autocomplete";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronDown,
  Clock,
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  Wallet,
  X,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  DataTableDateRangeFilter,
  DateRangeCalendar,
  type DateRangeFilterValue,
} from "@/components/shared/data-table/date-range-filter";
import { IntegerInput } from "@/components/shared/integer-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { tourListHref } from "@/features/tours/tour-search";
import { usePublicTourSearchOptions } from "@/features/tours/tours.queries";
import type { PublicTourSearch } from "@/features/tours/tours.schema";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { Link, useRouter } from "@/i18n/navigation";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import { PublicButton } from "./public-button";
import { usePublicPortalContainer } from "./public-experience";

type SearchProps = { search: PublicTourSearch };

const priceRanges = [
  { minPrice: undefined, maxPrice: 3_000_000 },
  { minPrice: 3_000_000, maxPrice: 5_000_000 },
  { minPrice: 5_000_000, maxPrice: 10_000_000 },
  { minPrice: 10_000_000, maxPrice: undefined },
];

function departureRange(search: PublicTourSearch) {
  return { from: search.departureFrom ?? "", to: search.departureTo ?? "" };
}

function departureFilters(range?: DateRangeFilterValue) {
  return {
    departureFrom: range?.from || undefined,
    departureTo: range?.to || undefined,
  };
}

export function TourSearchBar({ search }: SearchProps) {
  const t = useTranslations("publicSite.tourList");
  const router = useRouter();
  const portal = usePublicPortalContainer();
  const {
    search: value,
    setSearch,
    debouncedSearch,
  } = useDebounceSearch(search.q, { delay: 250 });
  const ready = Boolean(debouncedSearch && debouncedSearch === value.trim());
  const { data } = usePublicTourSearchOptions(
    useLocale(),
    debouncedSearch,
    ready,
  );
  const suggestions =
    ready && data ? [...new Set([...data.locations, ...data.titles])] : [];

  function submit(q: string) {
    router.push(tourListHref(search, { q: q.trim() }), { scroll: false });
  }

  return (
    <form
      role="search"
      className="mx-auto mt-7 flex max-w-xl items-center gap-2 rounded-full bg-background p-1.5 pl-4 text-foreground shadow-md focus-within:ring-2 focus-within:ring-ring"
      onSubmit={(event) => {
        event.preventDefault();
        submit(value);
      }}
    >
      <Autocomplete.Root
        items={suggestions}
        filter={null}
        value={value}
        onValueChange={(next, details) => {
          setSearch(next);

          if (details.reason === "item-press") {
            submit(next);
          }
        }}
      >
        <Autocomplete.Input
          aria-label={t("placeholder")}
          placeholder={t("placeholder")}
          maxLength={256}
          render={
            <Input className="h-11 rounded-full border-0 focus-visible:ring-0" />
          }
        />
        {portal && suggestions.length > 0 && (
          <Autocomplete.Portal container={portal}>
            <Autocomplete.Positioner className="z-50" sideOffset={10}>
              <Autocomplete.Popup className="w-(--anchor-width) min-w-64 max-w-(--available-width) rounded-xl bg-popover p-1.5 text-sm text-popover-foreground shadow-lg">
                <Autocomplete.List className="max-h-[min(18rem,var(--available-height))] overflow-y-auto overscroll-contain">
                  {(label: string) => (
                    <Autocomplete.Item
                      key={label}
                      value={label}
                      className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 wrap-anywhere data-highlighted:bg-muted"
                    >
                      {data?.locations.includes(label) ? (
                        <MapPin className="size-4 shrink-0" aria-hidden />
                      ) : (
                        <Search className="size-4 shrink-0" aria-hidden />
                      )}
                      {label}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        )}
      </Autocomplete.Root>
      <Button
        type="submit"
        aria-label={t("search")}
        className="size-11 rounded-full sm:w-auto sm:px-5"
      >
        <Search aria-hidden />
        <span className="hidden sm:inline">{t("search")}</span>
      </Button>
    </form>
  );
}

const dates = ["departureFrom", "departureTo"] as const;
const prices = ["minPrice", "maxPrice"] as const;

export function TourFilters({ search }: SearchProps) {
  const t = useTranslations("publicSite.tourList");
  const router = useRouter();
  const portal = usePublicPortalContainer();
  const { data, isError, refetch } = usePublicTourSearchOptions(useLocale());
  const [draft, setDraft] = useState(search);
  const [open, setOpen] = useState("");
  const invalidPrices =
    (draft.minPrice ?? 0) > (draft.maxPrice ?? 0xffffffff) ||
    (draft.maxPrice ?? 0) > 0xffffffff;

  function toggle(name: string, visible: boolean) {
    setDraft(search);
    setOpen(visible ? name : "");
  }

  function apply() {
    setOpen("");
    router.push(tourListHref(draft), { scroll: false });
  }

  const groups = [
    {
      name: "destinations",
      label: t("destinations"),
      icon: MapPin,
      content: (
        <div className="max-h-60 overflow-y-auto overscroll-contain">
          {data?.destinations.map(({ id, name }) => {
            const checked = draft.destinationIds.includes(id);

            return (
              <label
                key={id}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 wrap-anywhere hover:bg-muted"
              >
                <Checkbox
                  checked={checked}
                  disabled={!checked && draft.destinationIds.length >= 100}
                  onCheckedChange={(selected) =>
                    setDraft({
                      ...draft,
                      destinationIds: selected
                        ? [...draft.destinationIds, id]
                        : draft.destinationIds.filter((value) => value !== id),
                    })
                  }
                />
                {name}
              </label>
            );
          })}
          {!data?.destinations.length && (
            <p className="p-3 text-muted-foreground">{t("unavailable")}</p>
          )}
        </div>
      ),
    },
    {
      name: "days",
      label: t("days"),
      icon: Clock,
      content: (
        <div className="flex max-h-60 flex-wrap gap-2 overflow-y-auto overscroll-contain">
          {data?.durations.map((days) => (
            <Button
              key={days}
              variant={days === draft.durationDays ? "default" : "outline"}
              className="rounded-full"
              aria-pressed={days === draft.durationDays}
              onClick={() =>
                setDraft({
                  ...draft,
                  durationDays: days === draft.durationDays ? undefined : days,
                })
              }
            >
              {t("duration", { days })}
            </Button>
          ))}
          {!data?.durations.length && (
            <p className="p-3 text-muted-foreground">{t("unavailable")}</p>
          )}
        </div>
      ),
    },
    {
      name: "date",
      label: t("date"),
      icon: CalendarDays,
      content: (
        <div className="grid justify-items-center rounded-xl border">
          <DateRangeCalendar
            value={departureRange(draft)}
            onChange={(range) =>
              setDraft({ ...draft, ...departureFilters(range) })
            }
          />
          <div className="flex w-full flex-wrap justify-center gap-2 px-2 pb-2">
            {dates.map(
              (key) =>
                draft[key] && (
                  <Button
                    key={key}
                    size="xs"
                    variant="secondary"
                    aria-label={t("remove", { label: t(key) })}
                    onClick={() => setDraft({ ...draft, [key]: undefined })}
                  >
                    {t(key)} {formatDateOnly(draft[key])}
                    <X aria-hidden />
                  </Button>
                ),
            )}
          </div>
        </div>
      ),
    },
    {
      name: "price",
      label: t("price"),
      icon: Wallet,
      content: (
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground">{t("priceUnit")}</p>
          <div className="grid grid-cols-2 gap-2">
            {priceRanges.map(({ minPrice, maxPrice }) => {
              const selected =
                draft.minPrice === minPrice && draft.maxPrice === maxPrice;
              const price = [minPrice, maxPrice]
                .filter((value) => value !== undefined)
                .map((value) => value / 1_000_000)
                .join(" – ");

              return (
                <Button
                  key={price}
                  variant={selected ? "default" : "outline"}
                  className="rounded-full"
                  aria-pressed={selected}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      minPrice: selected ? undefined : minPrice,
                      maxPrice: selected ? undefined : maxPrice,
                    })
                  }
                >
                  {t(
                    !minPrice
                      ? "upToMillions"
                      : !maxPrice
                        ? "fromMillions"
                        : "rangeMillions",
                    { price },
                  )}
                </Button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {prices.map((key) => (
              <label key={key} className="grid min-w-0 gap-1.5 text-sm">
                {t(key)}
                <IntegerInput
                  maxLength={10}
                  placeholder={key === "minPrice" ? "0" : t("noLimit")}
                  value={draft[key]}
                  aria-invalid={invalidPrices}
                  onValueChange={(value) =>
                    setDraft({ ...draft, [key]: value })
                  }
                />
              </label>
            ))}
          </div>
          {invalidPrices && (
            <p role="alert" className="text-destructive">
              {t("priceRangeError")}
            </p>
          )}
        </div>
      ),
    },
    {
      name: "rating",
      label: t("rating"),
      icon: Star,
      content: (
        <div className="flex flex-wrap gap-2">
          {[5, 4, 3, 2, 1].map((count) => {
            const selected = count === draft.minRating;

            return (
              <Button
                key={count}
                variant={selected ? "default" : "outline"}
                className="rounded-full"
                aria-pressed={selected}
                onClick={() =>
                  setDraft({
                    ...draft,
                    minRating: selected ? undefined : count,
                  })
                }
              >
                {t("minRating", { count })}
              </Button>
            );
          })}
        </div>
      ),
    },
    {
      name: "sort",
      label: t("sort"),
      icon: ArrowUpDown,
      content: (
        <div className="flex flex-wrap gap-2">
          {(
            [
              "default",
              "price-asc",
              "price-desc",
              "soonest",
              "rating-desc",
            ] as const
          ).map((sort) => (
            <Button
              key={sort}
              variant={
                sort === (draft.sort ?? "default") ? "default" : "outline"
              }
              className="rounded-full"
              aria-pressed={sort === (draft.sort ?? "default")}
              onClick={() =>
                setDraft({
                  ...draft,
                  sort: sort === "default" ? undefined : sort,
                })
              }
            >
              {t(sort)}
            </Button>
          ))}
        </div>
      ),
    },
  ];
  const availableOnly = (
    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
      <Checkbox
        checked={Boolean((open === "mobile" ? draft : search).availableOnly)}
        onCheckedChange={(checked) => {
          if (open === "mobile") {
            setDraft({ ...draft, availableOnly: checked });
          } else {
            router.push(tourListHref(search, { availableOnly: checked }), {
              scroll: false,
            });
          }
        }}
      />
      {t("availableOnly")}
    </label>
  );
  const applyButton = (
    <PublicButton
      withArrow={false}
      className="h-10 w-full shrink-0"
      onClick={apply}
      disabled={invalidPrices}
    >
      {t("apply")}
    </PublicButton>
  );

  return (
    <div className="mb-7 space-y-4 border-b pb-6">
      <div className="hidden flex-wrap gap-3 md:flex">
        {groups.map(({ name, label, icon: Icon, content }) => {
          const trigger = (
            <Button
              disabled={!data && (name === "days" || name === "destinations")}
              variant="outline"
              className="h-11 gap-3 rounded-full px-5"
            >
              <Icon aria-hidden />
              {label}
              <ChevronDown aria-hidden />
            </Button>
          );

          if (name === "date") {
            return (
              <DataTableDateRangeFilter
                key={name}
                title={label}
                trigger={trigger}
                container={portal}
                value={departureRange(search)}
                onChange={(range) =>
                  router.push(tourListHref(search, departureFilters(range)), {
                    scroll: false,
                  })
                }
              />
            );
          }

          return (
            <Popover
              key={name}
              open={open === name}
              onOpenChange={(visible) => toggle(name, visible)}
            >
              <PopoverTrigger render={trigger} />
              {portal && (
                <PopoverContent
                  align="start"
                  portalContainer={portal}
                  className={
                    name === "price"
                      ? "w-88 gap-3 rounded-xl p-4"
                      : "gap-4 rounded-xl p-4"
                  }
                >
                  <PopoverTitle>{label}</PopoverTitle>
                  {content}
                  {applyButton}
                </PopoverContent>
              )}
            </Popover>
          );
        })}
        {availableOnly}
      </div>
      <Sheet
        open={open === "mobile"}
        onOpenChange={(visible) => toggle("mobile", visible)}
      >
        <SheetTrigger
          render={
            <Button
              variant="outline"
              className="h-11 w-full rounded-full md:hidden"
            />
          }
        >
          <SlidersHorizontal aria-hidden />
          {t("filters")}
        </SheetTrigger>
        {portal && (
          <SheetContent
            side="bottom"
            portalContainer={portal}
            className="max-h-[85dvh] rounded-t-2xl px-5 pb-6"
          >
            <SheetHeader className="px-0">
              <SheetTitle>{t("filters")}</SheetTitle>
            </SheetHeader>
            <div className="min-h-0 space-y-6 overflow-y-auto overscroll-contain p-1">
              {availableOnly}
              {groups.map(({ name, label, content }) => (
                <fieldset key={name} className="min-w-0">
                  <legend className="mb-2 font-medium">{label}</legend>
                  {content}
                </fieldset>
              ))}
            </div>
            {applyButton}
          </SheetContent>
        )}
      </Sheet>
      {isError && (
        <div role="alert" className="text-sm">
          {t("filtersError")}{" "}
          <Button variant="link" onClick={() => refetch()}>
            {t("retry")}
          </Button>
        </div>
      )}
      <ActiveTourFilters search={search} destinations={data?.destinations} />
    </div>
  );
}

function ActiveTourFilters({
  search,
  destinations,
}: SearchProps & { destinations?: { id: string; name: string }[] }) {
  const t = useTranslations("publicSite.tourList");
  const format = useFormatter();
  const { q, destinationIds, durationDays, minRating } = search;
  const chips: {
    key: string;
    label: string;
    changes: Partial<PublicTourSearch>;
  }[] = [];

  if (q) {
    chips.push({ key: "q", label: q, changes: { q: "" } });
  }

  destinationIds.forEach((id, index) => {
    const label =
      destinations?.find((option) => option.id === id)?.name ??
      `${t("destinations")} ${index + 1}`;
    chips.push({
      key: id,
      label,
      changes: {
        destinationIds: destinationIds.filter((value) => value !== id),
      },
    });
  });

  if (durationDays) {
    chips.push({
      key: "durationDays",
      label: t("duration", { days: durationDays }),
      changes: { durationDays: undefined },
    });
  }

  for (const key of dates) {
    const date = search[key];

    if (date) {
      chips.push({
        key,
        label: `${t(key)} ${formatDateOnly(date)}`,
        changes: { [key]: undefined },
      });
    }
  }

  for (const key of prices) {
    const price = search[key];

    if (price !== undefined) {
      chips.push({
        key,
        label: `${t(key)} ${format.number(price, vndFormatOptions)}`,
        changes: { [key]: undefined },
      });
    }
  }

  if (search.availableOnly) {
    chips.push({
      key: "availableOnly",
      label: t("availableOnly"),
      changes: { availableOnly: undefined },
    });
  }
  if (minRating) {
    chips.push({
      key: "minRating",
      label: t("minRating", { count: minRating }),
      changes: { minRating: undefined },
    });
  }
  if (search.sort) {
    chips.push({
      key: "sort",
      label: t(search.sort),
      changes: { sort: undefined },
    });
  }

  if (!chips.length) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {chips.map(({ key, label, changes }) => (
        <Link
          key={key}
          href={tourListHref(search, changes)}
          scroll={false}
          aria-label={t("remove", { label })}
          className="inline-flex max-w-full items-center gap-2 rounded-full bg-muted px-4 py-2 wrap-anywhere hover:bg-accent"
        >
          {label}
          <X className="size-4 shrink-0" aria-hidden />
        </Link>
      ))}
      <Link
        href="/retreats"
        scroll={false}
        className="px-3 underline underline-offset-4"
      >
        {t("clear")}
      </Link>
    </div>
  );
}
