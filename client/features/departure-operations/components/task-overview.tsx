"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { Button } from "@/components/ui/button";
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
    <details className="rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">
        {t("overview")} · {matches.length}
      </summary>
      <FilterToolbar label={t("overview")} className="my-4 gap-4">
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
      <div className="mt-4 max-h-96 divide-y overflow-auto text-sm">
        {!matches.length && <p>{t("noMatches")}</p>}
        {matches.map((item) => (
          <div
            key={item.id}
            className="grid gap-2 py-3 sm:grid-cols-[auto_1fr_auto]"
          >
            <Button variant="link" onClick={() => onView(item.departureId)}>
              {item.departureCode}
            </Button>
            <div className="break-words">
              <strong>
                {t(item.kind)} · {t(item.status)}
              </strong>
              <p>{item.content}</p>
            </div>
            <div>
              {item.operatorId && item.dueDate ? (
                <>
                  {item.operatorName} · {formatDateOnly(item.dueDate)}
                </>
              ) : (
                t("awaitingAssignment")
              )}
              {item.overdue && (
                <p className="text-destructive">{t("overdue")}</p>
              )}
              {item.dueToday && <p>{t("dueToday")}</p>}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
