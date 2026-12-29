import type { PublicTourSearch } from "./tours.schema";

export function tourSearchParams({
  q,
  destinationIds,
  durationDays,
  page,
  ...filters
}: PublicTourSearch) {
  const query = new URLSearchParams();

  if (q) {
    query.set("q", q);
  }
  if (destinationIds.length) {
    query.set("destinationIds", destinationIds.join(","));
  }
  if (durationDays) {
    query.set("durationDays", String(durationDays));
  }

  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== false) {
      query.set(key, String(value));
    }
  }

  if (page > 1) {
    query.set("page", String(page));
  }

  return query;
}

export function tourListHref(
  search: PublicTourSearch,
  changes: Partial<PublicTourSearch> = {},
) {
  const query = tourSearchParams({ ...search, page: 1, ...changes });

  return query.size ? `/retreats?${query}` : "/retreats";
}
