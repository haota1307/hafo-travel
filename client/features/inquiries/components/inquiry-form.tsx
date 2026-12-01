"use client";

import { useState, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
} from "@/components/ui/popover";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useLocale, useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { getInquiryContactSchema } from "../inquiry-contact.schema";
import {
  InquiryStatusSchema,
  InquiryProcessingSchema,
  type CreateInquiryInput,
  type Inquiry,
  type InquiryProcessingInput,
} from "../inquiries.schema";

const processingSchema = InquiryProcessingSchema.required();

type ProcessingValues = z.infer<typeof processingSchema>;

type FormValues = ProcessingValues & {
  name: string;
  email: string;
  phoneNumber: string;
  message: string;
  retreatSlug: string;
};

type Choice = { value: string; label: string };

type FormFieldProps = {
  name: string;
  label: string;
  error?: { message?: string };
  required?: boolean;
  children: ReactNode;
};

function FormField({ name, label, error, required, children }: FormFieldProps) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={name}>
        {label}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </FieldLabel>
      {children}
      <FieldError id={`${name}-error`} errors={[error]} />
    </Field>
  );
}

function initialProcessing(inquiry?: Inquiry): ProcessingValues {
  return {
    status: inquiry?.status ?? "new",
    ownerUserId: inquiry?.ownerUserId ?? "",
    followUp: inquiry?.followUp?.slice(0, 10) ?? "",
    note: inquiry?.note ?? "",
  };
}

type InquiryFormProps = {
  ownerOptions: Choice[];
  ownersLoading: boolean;
  pending: boolean;
  onClose: () => void;
} & (
  | {
      mode: "create";
      retreatOptions: Choice[];
      onSubmit: (values: CreateInquiryInput) => void;
    }
  | {
      mode: "edit";
      inquiry: Inquiry;
      onSubmit: (values: InquiryProcessingInput) => void;
    }
);

export function InquiryForm(props: InquiryFormProps) {
  const t = useTranslations("dashboard");
  const common = useTranslations("template");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const publicT = useTranslations("publicSite");
  const inquiry = props.mode === "edit" ? props.inquiry : undefined;
  const [initial] = useState(() => initialProcessing(inquiry));
  const createSchema = getInquiryContactSchema(publicT).safeExtend({
    ...processingSchema.shape,
    retreatSlug: z.string(),
  });
  const formSchema =
    props.mode === "create"
      ? createSchema
      : processingSchema.extend({
          name: z.string(),
          email: z.string(),
          phoneNumber: z.string(),
          message: z.string(),
          retreatSlug: z.string(),
        });
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      ...initial,
      name: "",
      email: "",
      phoneNumber: "",
      message: "",
      retreatSlug: "",
    },
  });

  function submit({
    name,
    email,
    phoneNumber,
    message,
    retreatSlug,
    ...processing
  }: FormValues) {
    if (props.mode === "create") {
      props.onSubmit({
        name,
        email: email || undefined,
        phoneNumber: phoneNumber || undefined,
        message: message || undefined,
        retreatSlug: retreatSlug || undefined,
        ...processing,
      });

      return;
    }

    const patch: InquiryProcessingInput = {};

    if (processing.status !== initial.status) {
      patch.status = processing.status;
    }
    if (processing.ownerUserId !== initial.ownerUserId) {
      patch.ownerUserId = processing.ownerUserId;
    }
    if (processing.followUp !== initial.followUp) {
      patch.followUp = processing.followUp;
    }
    if (processing.note !== initial.note) {
      patch.note = processing.note;
    }
    if (!Object.keys(patch).length) {
      props.onClose();

      return;
    }

    props.onSubmit(patch);
  }

  const ownerChoices = [
    { value: "", label: t("unassigned") },
    ...props.ownerOptions,
  ];
  const existingOwner = inquiry?.ownerUserId;

  if (
    existingOwner &&
    !ownerChoices.some((choice) => choice.value === existingOwner)
  ) {
    ownerChoices.push({
      value: existingOwner,
      label: inquiry.ownerName || existingOwner,
    });
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={handleSubmit(submit)}>
      {props.mode === "create" && (
        <>
          {(
            [
              {
                name: "name",
                label: t("fields.guest"),
                autoComplete: "name",
                maxLength: 256,
                required: true,
              },
              {
                name: "email",
                label: t("fields.email"),
                type: "email",
                autoComplete: "email",
                maxLength: 254,
              },
              {
                name: "phoneNumber",
                label: t("fields.phoneNumber"),
                type: "tel",
                autoComplete: "tel",
                maxLength: 32,
              },
            ] as const
          ).map(({ name, label, ...inputProps }) => (
            <FormField
              key={name}
              name={`inquiry-${name}`}
              label={label}
              error={errors[name]}
              required={name === "name"}
            >
              <Input
                id={`inquiry-${name}`}
                disabled={props.pending}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={
                  errors[name] ? `inquiry-${name}-error` : undefined
                }
                {...inputProps}
                {...register(name)}
              />
            </FormField>
          ))}
          <Controller
            control={control}
            name="retreatSlug"
            render={({ field }) => (
              <FormCombobox
                name={field.name}
                label={t("fields.tour")}
                disabled={props.pending}
                options={[
                  { value: "", label: t("inquiry.noRetreat") },
                  ...props.retreatOptions,
                ]}
                selection={{
                  value: field.value,
                  onChange: field.onChange,
                  onBlur: field.onBlur,
                  invalid: false,
                }}
              />
            )}
          />
          <FormField
            name="inquiry-message"
            label={t("message")}
            error={errors.message}
          >
            <Textarea
              id="inquiry-message"
              rows={3}
              maxLength={5000}
              disabled={props.pending}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={
                errors.message ? "inquiry-message-error" : undefined
              }
              {...register("message")}
            />
          </FormField>
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <FormCombobox
              name={field.name}
              label={t("status")}
              disabled={props.pending}
              options={InquiryStatusSchema.options.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              }))}
              selection={{
                value: field.value,
                onChange: field.onChange,
                onBlur: field.onBlur,
                invalid: false,
              }}
            />
          )}
        />
        <Controller
          control={control}
          name="ownerUserId"
          render={({ field }) => (
            <FormCombobox
              name={field.name}
              label={t("fields.owner")}
              disabled={props.pending || props.ownersLoading}
              options={ownerChoices}
              selection={{
                value: field.value,
                onChange: field.onChange,
                onBlur: field.onBlur,
                invalid: false,
              }}
            />
          )}
        />
      </div>
      <FormField
        name="inquiry-follow-up"
        label={t("fields.followUp")}
        error={errors.followUp}
      >
        <Controller
          name="followUp"
          control={control}
          render={({ field, fieldState }) => {
            const selected = field.value ? parseISO(field.value) : undefined;

            return (
              <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full min-w-0 justify-between border-input bg-transparent font-normal dark:bg-input/30"
                      id="inquiry-follow-up"
                      ref={field.ref}
                      onBlur={field.onBlur}
                      disabled={props.pending}
                      aria-invalid={fieldState.invalid}
                      aria-describedby={
                        fieldState.invalid
                          ? "inquiry-follow-up-error"
                          : undefined
                      }
                    />
                  }
                >
                  {selected
                    ? format(selected, "dd/MM/yyyy")
                    : common("pickADate")}
                  <CalendarDays className="text-muted-foreground" />
                </PopoverTrigger>
                {container && (
                  <PopoverContent
                    portalContainer={container}
                    align="start"
                    className="w-auto p-0"
                  >
                    <PopoverTitle className="sr-only">
                      {t("fields.followUp")}
                    </PopoverTitle>
                    <Calendar
                      mode="single"
                      locale={locale === "vi" ? vi : enUS}
                      selected={selected}
                      defaultMonth={selected}
                      onSelect={(date) => {
                        field.onChange(date ? format(date, "yyyy-MM-dd") : "");
                        setCalendarOpen(false);
                      }}
                    />
                  </PopoverContent>
                )}
              </Popover>
            );
          }}
        />
      </FormField>
      <FormField
        name="inquiry-note"
        label={t("internalNote")}
        error={errors.note}
      >
        <Textarea
          id="inquiry-note"
          rows={3}
          maxLength={2000}
          disabled={props.pending}
          aria-invalid={Boolean(errors.note)}
          aria-describedby={errors.note ? "inquiry-note-error" : undefined}
          {...register("note")}
        />
      </FormField>
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          disabled={props.pending}
          onClick={props.onClose}
        >
          {t("cancel")}
        </Button>
        <Button type="submit" disabled={props.pending}>
          {t(props.mode === "create" ? "addInquiry" : "save")}
        </Button>
      </div>
    </form>
  );
}
