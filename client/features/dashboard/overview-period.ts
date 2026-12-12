export const vietnamTimeZone = "Asia/Ho_Chi_Minh";

const hour = 60 * 60 * 1000;
const vietnamOffset = 7 * hour;
export const overviewDayMs = 24 * hour;

export const overviewPresets = [
  "today",
  "last7Days",
  "last30Days",
  "thisMonth",
  "lastMonth",
  "thisQuarter",
  "thisYear",
  "custom",
] as const;

type OverviewPreset = (typeof overviewPresets)[number];

export type OverviewSelection =
  | { preset: Exclude<OverviewPreset, "custom"> }
  | { preset: "custom"; from: string; to: string };

export type OverviewRange = {
  start: number;
  end: number;
};

export type OverviewPeriods = {
  current: OverviewRange;
  previous: OverviewRange;
  granularity: "hour" | "day" | "month";
};

export function getVietnamDate(timestamp: number) {
  return new Date(timestamp + vietnamOffset);
}

export function getVietnamDayStart(timestamp: number) {
  return (
    Math.floor((timestamp + vietnamOffset) / overviewDayMs) * overviewDayMs -
    vietnamOffset
  );
}

export function getVietnamMonthStart(timestamp: number, offset = 0) {
  const date = getVietnamDate(timestamp);

  return (
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1) -
    vietnamOffset
  );
}

function matchingDayEnd(timestamp: number, months: number) {
  const date = getVietnamDate(timestamp);
  const monthStart = getVietnamMonthStart(timestamp, months);
  const nextMonth = getVietnamMonthStart(timestamp, months + 1);
  const elapsed = date.getUTCDate() * overviewDayMs;

  return Math.min(monthStart + elapsed, nextMonth);
}

export function inOverviewRange(timestamp: number, range: OverviewRange) {
  return timestamp >= range.start && timestamp < range.end;
}

export function getOverviewPeriods(
  now: number,
  selection: OverviewSelection,
): OverviewPeriods {
  const today = getVietnamDayStart(now);
  const month = getVietnamMonthStart(now);

  switch (selection.preset) {
    case "today":
      return {
        current: { start: today, end: now + 1 },
        previous: {
          start: today - overviewDayMs,
          end: now - overviewDayMs + 1,
        },
        granularity: "hour",
      };
    case "lastMonth": {
      const start = getVietnamMonthStart(now, -1);

      return {
        current: { start, end: month },
        previous: { start: getVietnamMonthStart(now, -2), end: start },
        granularity: "day",
      };
    }
    case "thisMonth":
    case "thisQuarter":
    case "thisYear": {
      const date = getVietnamDate(now);
      const offset =
        selection.preset === "thisYear"
          ? date.getUTCMonth()
          : selection.preset === "thisQuarter"
            ? date.getUTCMonth() % 3
            : 0;
      const months =
        selection.preset === "thisYear"
          ? 12
          : selection.preset === "thisQuarter"
            ? 3
            : 1;

      return {
        current: {
          start: getVietnamMonthStart(now, -offset),
          end: today + overviewDayMs,
        },
        previous: {
          start: getVietnamMonthStart(now, -offset - months),
          end: matchingDayEnd(now, -months),
        },
        granularity: months === 1 ? "day" : "month",
      };
    }
    default: {
      const days = selection.preset === "last7Days" ? 7 : 30;
      const start =
        selection.preset === "custom"
          ? Date.parse(selection.from + "T00:00:00+07:00")
          : today - (days - 1) * overviewDayMs;
      const end =
        selection.preset === "custom"
          ? Date.parse(selection.to + "T00:00:00+07:00") + overviewDayMs
          : today + overviewDayMs;
      const length = end - start;

      return {
        current: { start, end },
        previous: { start: start - length, end: start },
        granularity:
          length <= overviewDayMs
            ? "hour"
            : length > 45 * overviewDayMs
              ? "month"
              : "day",
      };
    }
  }
}

export function getOverviewBuckets({
  current,
  previous,
  granularity,
}: OverviewPeriods) {
  function buckets(range: OverviewRange) {
    const result: OverviewRange[] = [];

    for (let start = range.start; start < range.end;) {
      const next =
        granularity === "month"
          ? getVietnamMonthStart(start, 1)
          : start + (granularity === "hour" ? hour : overviewDayMs);
      const end = Math.min(next, range.end);

      result.push({ start, end });
      start = end;
    }

    return result;
  }

  return { current: buckets(current), previous: buckets(previous) };
}
