"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { useBookingCustomers, type BookingReader } from "../bookings.queries";
import type { BookingCustomer } from "../bookings.schema";

function customerOption(customer: BookingCustomer) {
  return {
    value: customer.userId,
    label: `${customer.name} · ${customer.email}`,
  };
}

export function BookingCustomerPicker({
  reader,
  onSelect,
}: {
  reader: BookingReader;
  onSelect: (customer?: BookingCustomer) => void;
}) {
  const t = useTranslations("dashboard.booking");
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [selected, setSelected] = useState<BookingCustomer>();
  const customers = useBookingCustomers(reader, debouncedSearch);
  const matches =
    search.trim() === debouncedSearch ? (customers.data ?? []) : [];
  const results = matches.map(customerOption);
  const options = [
    { value: "manual", label: t("manualContact") },
    ...(selected &&
    !matches.some((customer) => customer.userId === selected.userId)
      ? [customerOption(selected)]
      : []),
    ...results,
  ];

  return (
    <div className="grid gap-3">
      <FormCombobox
        name="customerUserId"
        label={t("customerAccount")}
        placeholder=""
        options={options}
        remoteSearch={{
          placeholder: t("customerSearch"),
          onChange: setSearch,
          results: search.trim() ? results : undefined,
        }}
        selection={{
          value: selected?.userId ?? "",
          onChange: (id) => {
            const customer =
              selected?.userId === id
                ? selected
                : matches.find((item) => item.userId === id);

            setSelected(customer);
            onSelect(customer);
          },
          onBlur: () => {},
          invalid: false,
        }}
      />
      {customers.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t("customerLoadError")}
        </p>
      )}
    </div>
  );
}
