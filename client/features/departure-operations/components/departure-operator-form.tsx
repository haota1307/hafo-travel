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

export function DepartureOperatorForm({
  reader,
  operation,
}: {
  reader: DepartureReader;
  operation: DepartureOperation;
}) {
  const t = useTranslations("dashboard.departureOperations");
  const current = operation.operatorId ?? "";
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

  return (
    <form
      className="mt-4 grid max-w-md gap-3"
      onSubmit={(event) => {
        event.preventDefault();

        if (eligible && selected !== current && !update.isPending) {
          update.mutate(selected || null);
        }
      }}
    >
      <FormCombobox
        name="operatorId"
        label={t("assignOperator")}
        options={options}
        disabled={operators.isPending || update.isPending}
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
      <Button
        type="submit"
        className="justify-self-start"
        disabled={
          !eligible ||
          selected === current ||
          operators.isPending ||
          update.isPending
        }
      >
        {t("saveOperator")}
      </Button>
    </form>
  );
}
