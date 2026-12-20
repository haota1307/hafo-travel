"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import {
  Field,
  FieldLabel,
  FieldError,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { vndFormatOptions } from "@/lib/utils";
import type { BookingBalance, CollectionInput } from "../payments.schema";

const defaultPercent = "30";

export function collectionAmount(
  order: BookingBalance,
  value: CollectionInput,
) {
  if (value.paymentType === "full") {
    return order.remainingVnd;
  }
  if (value.paymentType === "supplement") {
    return Number(value.amount ?? order.remainingVnd - order.pendingVnd);
  }

  return Math.round(
    value.amount !== undefined
      ? Number(value.amount)
      : (order.totalVnd * Number(value.percent ?? defaultPercent)) / 100,
  );
}

export function isValidCollection(
  order: BookingBalance,
  value: CollectionInput,
) {
  const amount = collectionAmount(order, value);

  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > order.remainingVnd - order.pendingVnd
  ) {
    return false;
  }
  if (value.paymentType === "supplement") {
    return order.depositPaid;
  }

  return (
    value.paymentType === "full" ||
    (!order.depositPaid && !order.pendingVnd && amount < order.totalVnd)
  );
}

export function PaymentAmountFields({
  order,
  value,
  onChange,
  disabled,
}: {
  order: BookingBalance;
  value: CollectionInput;
  onChange: (value: CollectionInput) => void;
  disabled: boolean;
}) {
  const t = useTranslations("dashboard.payment");
  const format = useFormatter();
  const id = useId();
  const types = order.depositPaid
    ? (["supplement", "full"] as const)
    : (["deposit", "full"] as const);
  const amount = collectionAmount(order, value);
  const deposit = value.paymentType === "deposit" ? value : undefined;
  const valid = isValidCollection(order, value);
  const available = order.remainingVnd - order.pendingVnd;
  const percent =
    deposit?.amount !== undefined
      ? Number(((amount * 100) / order.totalVnd).toFixed(6))
      : (deposit?.percent ?? defaultPercent);

  return (
    <FieldSet disabled={disabled}>
      <FieldLegend variant="label">
        {t("paymentType")} <span className="text-destructive">*</span>
      </FieldLegend>
      <RadioGroup
        aria-label={t("paymentType")}
        className="flex flex-wrap gap-4"
        value={value.paymentType}
        disabled={disabled}
        onValueChange={(type) => {
          if (type === "deposit" || type === "supplement" || type === "full") {
            onChange({ paymentType: type });
          }
        }}
      >
        {types.map((type) => (
          <FieldLabel key={type} htmlFor={`${id}-${type}`}>
            <RadioGroupItem id={`${id}-${type}`} value={type} />
            {t(type)}
          </FieldLabel>
        ))}
      </RadioGroup>
      {order.pendingVnd > 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          {t("supplementLimit", {
            pending: format.number(order.pendingVnd, vndFormatOptions),
            available: format.number(available, vndFormatOptions),
          })}
        </p>
      )}
      {value.paymentType === "supplement" && (
        <Field>
          <FieldLabel htmlFor={`${id}-supplement`}>
            {t("supplementAmount")}
            <span className="text-destructive">*</span>
          </FieldLabel>
          <Input
            id={`${id}-supplement`}
            type="number"
            min={1}
            max={available}
            required
            value={value.amount ?? amount}
            aria-invalid={!valid}
            onChange={(event) =>
              onChange({
                paymentType: "supplement",
                amount: event.target.value,
              })
            }
          />
          {!valid && (
            <FieldError>
              {t("supplementError", {
                available: format.number(available, vndFormatOptions),
              })}
            </FieldError>
          )}
        </Field>
      )}
      {deposit && (
        <>
          <div className="grid grid-cols-[2fr_3fr] gap-3">
            <Field>
              <FieldLabel htmlFor={`${id}-percent`}>
                {t("depositPercent")}
                <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id={`${id}-percent`}
                type="number"
                step="any"
                required
                value={deposit.amount === "" ? "" : percent}
                aria-invalid={!valid}
                onChange={(event) =>
                  onChange({
                    paymentType: "deposit",
                    percent: event.target.value,
                  })
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-amount`}>
                {t("depositAmount")}
                <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id={`${id}-amount`}
                type="number"
                step="any"
                required
                value={deposit.percent === "" ? "" : (deposit.amount ?? amount)}
                aria-invalid={!valid}
                onChange={(event) =>
                  onChange({
                    paymentType: "deposit",
                    amount: event.target.value,
                  })
                }
              />
            </Field>
          </div>
          {valid ? (
            <p
              className="text-sm font-semibold tabular-nums"
              aria-live="polite"
            >
              {format.number(amount, vndFormatOptions)}
            </p>
          ) : (
            <FieldError>{t("depositError")}</FieldError>
          )}
        </>
      )}
    </FieldSet>
  );
}
