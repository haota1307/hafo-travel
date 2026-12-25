"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { Checkbox } from "@/components/ui/checkbox";
import { FilterToolbar } from "@/components/shared/data-table/toolbar";
import { formatDateOnly } from "@/lib/format-date-time";
import type { TaskSummary } from "../departure-operations.schema";

export function TaskOverview({
  items,
  onView,
}: {
  items: TaskSummary[];
  onView: (id: string) => void;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const [filters, setFilters] = useState({
    mine: false,
    open: false,
    dueToday: false,
    overdue: false,
    kind: "",
    operator: "",
    departure: "",
  });
  const matches = items.filter(
    (item) =>
      (!filters.mine || item.mine) &&
      (!filters.open || item.status !== "completed") &&
      (!filters.dueToday || item.dueToday) &&
      (!filters.overdue || item.overdue) &&
      (!filters.kind || filters.kind === item.kind) &&
      (!filters.operator || filters.operator === item.operatorId) &&
      (!filters.departure || filters.departure === item.departureId),
  );
  const choices = {
    kind: new Map(items.map((item) => [item.kind, t(item.kind)])),
    operator: new Map(
      items
        .filter((item) => item.operatorId)
        .map((item) => [item.operatorId, item.operatorName]),
    ),
    departure: new Map(
      items.map((item) => [item.departureId, item.departureCode]),
    ),
  };

  return (
    <>
      <FilterToolbar label={t("overview")} className="flex-none gap-4">
        {(["mine", "open", "dueToday", "overdue"] as const).map((key) => (
          <label key={key} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={filters[key]}
              onCheckedChange={(checked) =>
                setFilters({
                  ...filters,
                  [key]: checked,
                  ...(key === "dueToday"
                    ? { overdue: false }
                    : key === "overdue"
                      ? { dueToday: false }
                      : {}),
                })
              }
            />
            {t(key)}
          </label>
        ))}
        <div className="grid w-full gap-3 sm:grid-cols-3">
          {(["kind", "operator", "departure"] as const).map((key) => (
            <FormCombobox
              key={key}
              name={"filter-" + key}
              label={t(key)}
              options={[
                { value: "", label: t("all") },
                ...Array.from(choices[key], ([value, label]) => ({
                  value,
                  label,
                })),
              ]}
              selection={{
                value: filters[key],
                onChange: (value) => setFilters({ ...filters, [key]: value }),
                onBlur: () => undefined,
                invalid: false,
              }}
            />
          ))}
        </div>
      </FilterToolbar>
      <div className="divide-y rounded-lg border text-sm">
        {!matches.length && (
          <p role="status" className="p-6 text-center text-muted-foreground">
            {t(items.length ? "noMatches" : "empty")}
          </p>
        )}
        {matches.length > 0 && (
          <p role="status" className="px-4 py-2 text-muted-foreground">
            {t("overview")} · {matches.length}
          </p>
        )}
        {matches.map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => onView(item.departureId)}
            className="grid w-full cursor-pointer gap-2 px-4 py-3 text-start [overflow-wrap:anywhere] hover:bg-muted/50 sm:grid-cols-[1fr_auto]"
          >
            <span>
              <strong>
                {item.departureCode} · {t(item.kind)}
              </strong>
              <span className="block">{item.content}</span>
              <span className="block text-muted-foreground">
                {item.operatorId && item.dueDate ? (
                  <>
                    {item.operatorName} · {formatDateOnly(item.dueDate)}
                  </>
                ) : (
                  t("awaitingAssignment")
                )}
              </span>
            </span>
            <span className="sm:text-end">
              {t(item.status)}
              {item.overdue && (
                <span className="block text-destructive">{t("overdue")}</span>
              )}
              {item.dueToday && <span className="block">{t("dueToday")}</span>}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
