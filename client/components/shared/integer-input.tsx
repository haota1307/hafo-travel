import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";

type IntegerInputProps = Omit<
  ComponentProps<typeof Input>,
  "type" | "inputMode" | "pattern" | "value" | "onChange"
> & {
  value?: number;
  onValueChange: (value: number | undefined) => void;
};

export function IntegerInput({
  value,
  onValueChange,
  ...props
}: IntegerInputProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={Number.isNaN(value) ? "" : (value ?? "")}
      onChange={(event) => {
        const text = event.currentTarget.value;
        const next = Number(text);

        if (/^[0-9]*$/.test(text) && Number.isSafeInteger(next)) {
          onValueChange(text ? next : undefined);
        }
      }}
    />
  );
}
