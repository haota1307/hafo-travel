"use client";

import {
  SheetDraft,
  DashboardSheet,
  DashboardEditFooter,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { useFormatter, useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { IntegerInput } from "@/components/shared/integer-input";
import { PageError } from "@/components/shared/page-error";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import { DepartureOperationStatusBadge } from "@/features/departure-operations/components/departure-operation-status-badge";
import { isCreateInProgress } from "@/lib/create-idempotency";
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";

import {
  useDeparture,
  useDepartureTours,
  useSaveDeparture,
  type DepartureReader,
} from "../departures.queries";
import {
  DepartureStatusSchema,
  WriteDepartureSchema,
  type Departure,
  type DepartureStatus,
  type WriteDeparture,
} from "../departures.schema";

export function DepartureStatusBadge({ status }: { status: DepartureStatus }) {
  const t = useTranslations("dashboard.departure.statuses");

  return (
    <StatusBadge tone={status === "open" ? "success" : "error"}>
      {t(status)}
    </StatusBadge>
  );
}

function DepartureStatusBadges({ departure }: { departure: Departure }) {
  const { status, operationStatus } = departure;

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <DepartureStatusBadge status={status} />
      {operationStatus && (
        <DepartureOperationStatusBadge status={operationStatus} />
      )}
    </span>
  );
}

function DepartureForm({
  record,
  tourOptions,
  pending,
  onClose,
  onSave,
  footerStart,
}: {
  footerStart?: React.ReactNode;
  record?: Departure;
  tourOptions: { id: string; title: string }[];
  pending: boolean;
  onClose: () => void;
  onSave: (input: WriteDeparture) => void;
}) {
  const t = useTranslations("dashboard");
  const occupiedSeats =
    (record?.heldSeats ?? 0) + (record?.confirmedSeats ?? 0);
  const tourAvailable =
    !record || tourOptions.some(({ id }) => id === record.tourId);
  const {
    control,
    handleSubmit,
    formState: { isDirty, dirtyFields, errors },
  } = useForm<WriteDeparture>({
    resolver: zodResolver(WriteDepartureSchema),
    defaultValues: record
      ? {
          ...record,
          tourId: tourAvailable ? record.tourId : "",
          childPriceVnd: record.childPriceVnd ?? null,
          infantPriceVnd: record.infantPriceVnd ?? null,
        }
      : {
          tourId: "",
          departureDate: "",
          capacity: Number.NaN,
          priceVnd: Number.NaN,
          childPriceVnd: null,
          infantPriceVnd: null,
          status: "closed",
        },
  });
  const fields = [
    { name: "capacity", label: t("departure.capacity"), required: true },
    { name: "priceVnd", label: t("departure.priceVnd"), required: true },
    {
      name: "childPriceVnd",
      label: t("departure.childPriceVnd"),
      required: false,
    },
    {
      name: "infantPriceVnd",
      label: t("departure.infantPriceVnd"),
      required: false,
    },
  ] as const;

  function submit(values: WriteDeparture) {
    onSave({
      ...values,
      childPriceVnd:
        !record || dirtyFields.childPriceVnd ? values.childPriceVnd : undefined,
      infantPriceVnd:
        !record || dirtyFields.infantPriceVnd
          ? values.infantPriceVnd
          : undefined,
    });
  }

  return (
    <form
      className="flex grow shrink-0 flex-col gap-4"
      noValidate
      onSubmit={handleSubmit(submit)}
    >
      <SheetDraft dirty={isDirty} />
      {occupiedSeats > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("departure.activeBookings", { count: occupiedSeats })}
        </p>
      )}
      {!tourAvailable && tourOptions.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("departure.chooseActiveTour")}
        </p>
      )}
      <Controller
        name="tourId"
        control={control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FormCombobox
              name={field.name}
              label={t("fields.tour")}
              options={tourOptions.map(({ id, title }) => ({
                value: id,
                label: title,
              }))}
              required
              disabled={pending || occupiedSeats > 0}
              selection={{
                value: field.value,
                onBlur: field.onBlur,
                onChange: field.onChange,
                invalid: fieldState.invalid,
                describedBy: fieldState.invalid
                  ? "departure-tour-error"
                  : undefined,
              }}
            />
            {fieldState.invalid && (
              <FieldError id="departure-tour-error">
                {t("departure.errors.tour")}
              </FieldError>
            )}
          </Field>
        )}
      />
      <Controller
        name="departureDate"
        control={control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="departure-date">
              {t("departure.date")}
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            </FieldLabel>
            <FormDatePicker
              id="departure-date"
              label={t("departure.date")}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
              disabled={pending || occupiedSeats > 0}
              invalid={fieldState.invalid}
            />
            {fieldState.invalid && (
              <FieldError id="departure-date-error">
                {t("departure.errors.date")}
              </FieldError>
            )}
          </Field>
        )}
      />
      {fields.map(({ name, label, required }) => {
        const id = `departure-${name}`;
        const invalid = Boolean(errors[name]);

        return (
          <Field key={name} data-invalid={invalid}>
            <FieldLabel htmlFor={id}>
              {label}
              {required && (
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              )}
            </FieldLabel>
            <Controller
              name={name}
              control={control}
              render={({ field: { onChange, ...field } }) => (
                <IntegerInput
                  {...field}
                  id={id}
                  value={field.value ?? undefined}
                  required={required}
                  disabled={pending}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? `${id}-error` : undefined}
                  onValueChange={(value) =>
                    onChange(value ?? (required ? Number.NaN : null))
                  }
                />
              )}
            />
            {invalid && (
              <FieldError id={`${id}-error`}>
                {t(
                  name === "capacity"
                    ? "departure.errors.capacity"
                    : "departure.errors.priceVnd",
                )}
              </FieldError>
            )}
          </Field>
        );
      })}
      <Controller
        name="status"
        control={control}
        render={({ field }) => (
          <FormCombobox
            name={field.name}
            label={t("status")}
            options={DepartureStatusSchema.options
              .filter(
                (value) =>
                  value !== "open" ||
                  (record?.operationStatus !== "completed" &&
                    record?.operationStatus !== "departed" &&
                    record?.operationStatus !== "cancelled"),
              )
              .map((value) => ({
                value,
                label: t(`departure.statuses.${value}`),
              }))}
            required
            disabled={pending}
            selection={{
              value: field.value,
              onBlur: field.onBlur,
              onChange: (value) => {
                const status = DepartureStatusSchema.safeParse(value);

                if (status.success) {
                  field.onChange(status.data);
                }
              },
              invalid: false,
            }}
          />
        )}
      />
      {record ? (
        <DashboardEditFooter
          start={footerStart}
          onCancel={onClose}
          pending={pending}
          disabled={!tourOptions.length}
        />
      ) : (
        <DashboardSheetFooter onClose={onClose} pending={pending}>
          <Button type="submit" disabled={pending || !tourOptions.length}>
            {t("save")}
          </Button>
        </DashboardSheetFooter>
      )}
    </form>
  );
}

export function DepartureSheet({
  id,
  reader,
  locale,
  canEdit,
  startEditing,
  onEdit,
  onCancelEdit,
  onDelete,
  onClose,
}: {
  id?: string;
  reader: DepartureReader;
  locale: string;
  canEdit: boolean;
  startEditing?: boolean;
  onEdit?: () => void;
  onCancelEdit?: () => void;
  onDelete?: (record: Departure) => void;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("dashboardCommon");
  const format = useFormatter();
  const editing = !id || (canEdit && Boolean(startEditing));
  const detail = useDeparture(reader, locale, id);
  const options = useDepartureTours(reader, locale, editing);
  const save = useSaveDeparture(reader, locale, id);
  const record = detail.data;
  const loadingDetail = Boolean(id) && detail.isPending;
  const ready = !loadingDetail && !detail.isError;
  const title = id ? (record?.tourTitle ?? t("detail")) : t("departure.add");

  const deleteButton = ready && record && onDelete && (
    <Button
      type="button"
      variant="destructive"
      disabled={save.isPending}
      onClick={() => onDelete(record)}
    >
      {t("departure.delete")}
    </Button>
  );

  function price(value: number | undefined) {
    if (value === undefined) {
      return t("departure.priceUnset");
    }
    if (value === 0) {
      return t("departure.priceFree");
    }

    return format.number(value, vndFormatOptions);
  }

  function submit(input: WriteDeparture) {
    save.mutate(input, {
      onSuccess: () => {
        toast.add({ type: "success", title: t("departure.saved") });
        onClose();
      },
      onError: (error) =>
        toast.add({
          type: "error",
          title: t(
            error instanceof HttpError &&
              error.message === "INVALID_DEPARTURE_MEETING_DATE"
              ? "departure.meetingConflict"
              : error instanceof HttpError && error.status === 409 && id
                ? "departure.bookingConflict"
                : !id && isCreateInProgress(error)
                  ? "departure.createPending"
                  : "departure.saveFailed",
          ),
        }),
    });
  }

  function discard() {
    if (!id) {
      save.discardKey();
    }

    onClose();
  }

  return (
    <DashboardSheet onClose={discard} pending={save.isPending}>
      <DashboardSheetHeader
        description={id ? t("nav.departures") : t("departure.addDescription")}
        title={title}
        badge={
          record && (
            <>
              <span className="text-sm font-normal text-muted-foreground">
                {record.code}
              </span>
              <DepartureStatusBadges departure={record} />
            </>
          )
        }
      />
      <DashboardSheetBody>
        {loadingDetail && <p role="status">{common("loading")}</p>}
        {detail.isError && (
          <PageError
            status={
              detail.error instanceof HttpError
                ? detail.error.status
                : undefined
            }
            onRetry={() => detail.refetch()}
            retrying={detail.isFetching}
            className="min-h-56"
          />
        )}
        {ready && editing && (
          <>
            {options.isPending && <p role="status">{common("loading")}</p>}
            {options.isError && (
              <PageError
                status={
                  options.error instanceof HttpError
                    ? options.error.status
                    : undefined
                }
                onRetry={() => options.refetch()}
                retrying={options.isFetching}
                className="min-h-56"
              />
            )}
            {options.isSuccess && (
              <>
                {!options.data.length && (
                  <p className="text-sm text-muted-foreground">
                    {t("departure.noTours")}
                  </p>
                )}
                <DepartureForm
                  record={record}
                  tourOptions={options.data}
                  pending={save.isPending}
                  onClose={id && onCancelEdit ? onCancelEdit : discard}
                  footerStart={deleteButton}
                  onSave={submit}
                />
              </>
            )}
          </>
        )}
        {ready && !editing && record && (
          <DetailList
            items={[
              [
                t("departure.date"),
                <time key="departure-date" dateTime={record.departureDate}>
                  {formatDateOnly(record.departureDate)}
                </time>,
              ],
              [t("departure.capacity"), format.number(record.capacity)],
              [
                t("departure.remainingSeats"),
                `${format.number(record.remainingSeats)}/${format.number(record.capacity)}`,
              ],
              [t("departure.price"), price(record.priceVnd)],
              [t("departure.childPrice"), price(record.childPriceVnd)],
              [t("departure.infantPrice"), price(record.infantPriceVnd)],
            ].map(([label, value]) => ({ label: String(label), value }))}
          />
        )}
      </DashboardSheetBody>
      {!editing && (
        <DashboardSheetFooter onClose={discard} start={deleteButton}>
          {ready && record && canEdit && onEdit && (
            <Button onClick={onEdit}>{t("departure.edit")}</Button>
          )}
        </DashboardSheetFooter>
      )}
    </DashboardSheet>
  );
}
