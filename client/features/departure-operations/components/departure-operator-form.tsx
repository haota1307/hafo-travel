"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import type { DepartureReader } from "@/features/departures/departures.queries";

import {
  useDepartureOperators,
  useUpdateDepartureOperator,
} from "../departure-operations.queries";
import type { DepartureOperation } from "../departure-operations.schema";

export function useDepartureOperatorField(
  reader: DepartureReader,
  operation: DepartureOperation,
  disabled: boolean,
) {
  const t = useTranslations("dashboard.departureOperations");
  const [current, setCurrent] = useState(operation.operatorId ?? "");
  const [selected, setSelected] = useState(current);
  const operators = useDepartureOperators(reader);
  const update = useUpdateDepartureOperator(reader, operation.id);
  const options: { value: string; label: string; disabled?: boolean }[] = [
    { value: "", label: t("unassignedOperator") },
    ...(operators.data ?? []).map(({ userId, name }) => ({
      value: userId,
      label: name,
    })),
  ];
  const eligible = options.some(({ value }) => value === selected);

  if (current && !options.some(({ value }) => value === current)) {
    options.push({
      value: current,
      label: operation.operatorName ?? current,
      disabled: true,
    });
  }

  const changed = selected !== current;
  const blocked = changed && (!eligible || operators.isPending);

  async function save() {
    await update.mutateAsync(selected || null);
    setCurrent(selected);
  }

  const field = (
    <div className="grid gap-3">
      <FormCombobox
        name="operatorId"
        label={t("assignOperator")}
        options={options}
        disabled={operators.isPending || disabled}
        selection={{
          value: selected,
          onChange: (value) => {
            setSelected(value);
            update.reset();
          },
          onBlur: () => undefined,
          invalid: update.isError,
        }}
      />
      {operators.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">
            {t("operatorsError")}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={operators.isFetching}
            onClick={() => void operators.refetch()}
          >
            {t("retryOperators")}
          </Button>
        </div>
      )}
      {update.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t("assignmentError")}
        </p>
      )}
    </div>
  );

  return { field, changed, blocked, save };
}
