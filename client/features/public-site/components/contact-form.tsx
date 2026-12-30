"use client";

import { useDiscardDialog } from "@/components/shared/use-discard-dialog";
import { useUnsavedNavigation } from "@/hooks/use-unsaved-navigation";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { useGetSession } from "@/features/auth/auth.queries";
import {
  getGuestCounts,
  GuestCountsSchema,
  type GuestCounts,
} from "@/features/departures/departure-selection";
import type { TourDeparture } from "@/features/departures/departures.schema";
import {
  getInquiryContactSchema,
  inquiryContactNameMaxLength,
} from "@/features/inquiries/inquiry-contact.schema";
import { useSubmitInquiry } from "@/features/inquiries/inquiries.queries";
import { usePublicTour } from "@/features/tours/tours.queries";
import {
  TourLocaleSchema,
  type GuestAgeRules,
} from "@/features/tours/tours.schema";
import { getUserName } from "@/features/users/users-ui";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { getApiErrorCode } from "@/lib/api-error";
import { isCreateInProgress } from "@/lib/create-idempotency";
import { HttpError } from "@/lib/http";
import { DepartureSelectionFields } from "./departure-selection-fields";
import { PublicButton } from "./public-button";

export type ContactFormProps = {
  retreat?: {
    slug: string;
    title: string;
    departures: TourDeparture[];
    guestAgeRules?: GuestAgeRules;
  };
  selectedDeparture?: { id?: string; counts: GuestCounts };
};

export function ContactForm({
  retreat: initialRetreat,
  selectedDeparture,
}: ContactFormProps) {
  const t = useTranslations("publicSite");
  const locale = useLocale();
  const [retreat, setRetreat] = useState(initialRetreat);
  const [withDeparture, setWithDeparture] = useState(
    Boolean(selectedDeparture),
  );
  const [departureId, setDepartureId] = useState(selectedDeparture?.id);
  const [counts, setCounts] = useState<Partial<GuestCounts>>(
    selectedDeparture?.counts ?? {},
  );
  const departureLookup = usePublicTour(initialRetreat?.slug, locale, false);
  const { data: session } = useGetSession();
  const submission = useSubmitInquiry();
  const edited = useRef(new Set<string>());
  const ContactSchema = getInquiryContactSchema(t);
  const {
    register,
    handleSubmit,
    getValues,
    resetField,
    formState: { errors, isDirty },
  } = useForm<z.infer<typeof ContactSchema>>({
    resolver: zodResolver(ContactSchema),
    defaultValues: { name: "", email: "", phoneNumber: "", message: "" },
  });
  const selectionKey = JSON.stringify([
    withDeparture,
    departureId,
    getGuestCounts(counts),
  ]);
  const [savedSelection, setSavedSelection] = useState(selectionKey);
  const { request, dialog } = useDiscardDialog();
  useUnsavedNavigation(isDirty || selectionKey !== savedSelection, request);

  const departure = retreat?.departures.find(({ id }) => id === departureId);
  const guests = GuestCountsSchema.safeParse(getGuestCounts(counts));
  const refreshing = departureLookup.isFetching;
  const busy = submission.isPending || refreshing;
  const canSubmit =
    !busy && (!withDeparture || Boolean(departure && guests.success));
  const canStartNew =
    submission.isError &&
    (!(submission.error instanceof HttpError) ||
      submission.error.status >= 500 ||
      submission.error.status === 408 ||
      getApiErrorCode(submission.error) === "IDEMPOTENCY_CONFLICT");

  async function refreshDepartures() {
    if (!retreat || refreshing) {
      return;
    }

    setDepartureId(undefined);

    try {
      const { data: tour } = await departureLookup.refetch({
        throwOnError: true,
      });

      setRetreat(
        tour
          ? {
              slug: tour.slug,
              title: tour.page.title,
              departures: tour.departures,
              guestAgeRules: tour.guestAgeRules,
            }
          : undefined,
      );
    } catch {
      setRetreat({ ...retreat, departures: [] });
    }
  }

  useEffect(() => {
    const user = session?.user;
    const defaults = {
      name: user ? getUserName(user) : "",
      email: user?.email ?? "",
      phoneNumber: user?.phoneNumber ?? "",
    };

    for (const key of ["name", "email", "phoneNumber"] as const) {
      if (!edited.current.has(key)) {
        resetField(key, { defaultValue: defaults[key] });
      }
    }
  }, [session, resetField]);

  return (
    <form
      className="contact-form"
      data-anim="contacts-form"
      noValidate
      onChange={(event) => {
        if (event.target instanceof HTMLInputElement) {
          edited.current.add(event.target.name);
        }
      }}
      onSubmit={handleSubmit((values) => {
        if (!canSubmit) {
          return;
        }

        const departureSelection =
          withDeparture && departure && guests.success
            ? {
                departureId: departure.id,
                departureDate: departure.departureDate,
                locale: TourLocaleSchema.parse(locale),
                ...guests.data,
              }
            : undefined;

        submission.mutate(
          {
            ...values,
            email: values.email || undefined,
            phoneNumber: values.phoneNumber || undefined,
            retreatSlug: retreat?.slug,
            departureSelection,
          },
          {
            onSuccess: () => {
              setSavedSelection(selectionKey);

              for (const key of ["name", "email", "phoneNumber"] as const) {
                if (getValues(key) === values[key]) {
                  resetField(key, { defaultValue: values[key] });
                }
              }

              if (getValues("message").trim() === values.message) {
                resetField("message");
              }

              toast.add({ type: "success", title: t("contactSent") });
            },
            onError: (error) => {
              if (
                error instanceof HttpError &&
                error.status === 409 &&
                getApiErrorCode(error) === "DEPARTURE_UNAVAILABLE"
              ) {
                submission.discardKey();
                void refreshDepartures();

                return;
              }

              if (isCreateInProgress(error)) {
                toast.add({ type: "info", title: t("contactPending") });

                return;
              }

              let message:
                "contactFailed" | "contactRateLimited" | "contactConflict" =
                "contactFailed";

              if (error instanceof HttpError && error.status === 429) {
                message = "contactRateLimited";
              } else if (getApiErrorCode(error) === "IDEMPOTENCY_CONFLICT") {
                message = "contactConflict";
              }

              toast.add({ type: "error", title: t(message) });
            },
          },
        );
      })}
    >
      {dialog}
      <FieldGroup>
        {retreat && <p>{t("inquiryRetreat", { name: retreat.title })}</p>}
        {withDeparture && (
          <div className="grid gap-3 rounded-lg border p-4">
            {!departure && (
              <div className="grid gap-2" role="status">
                <p>
                  {t(
                    refreshing
                      ? "departureQuote.refreshing"
                      : "departureQuote.unavailable",
                  )}
                </p>
                {departureLookup.isError && !refreshing && (
                  <Button
                    type="button"
                    variant="outline"
                    className="justify-self-start"
                    onClick={() => void refreshDepartures()}
                  >
                    {t("departureQuote.retry")}
                  </Button>
                )}
              </div>
            )}
            {retreat && retreat.departures.length > 0 && (
              <DepartureSelectionFields
                departures={retreat.departures}
                departure={departure}
                guestAgeRules={retreat.guestAgeRules}
                counts={counts}
                onDepartureChange={setDepartureId}
                onCountsChange={setCounts}
                disabled={busy}
              />
            )}
            {!departure && !refreshing && (
              <Button
                type="button"
                variant="outline"
                className="justify-self-start"
                onClick={() => setWithDeparture(false)}
              >
                {t("departureQuote.generalInquiry")}
              </Button>
            )}
          </div>
        )}
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor="public-name">
            {t("name")}{" "}
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </FieldLabel>
          <Input
            id="public-name"
            autoComplete="name"
            required
            maxLength={inquiryContactNameMaxLength * 2}
            placeholder={t("name")}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "public-name-error" : undefined}
            {...register("name")}
          />
          <FieldError id="public-name-error" errors={[errors.name]} />
        </Field>
        <div className="contact-form-row">
          <Field data-invalid={Boolean(errors.email)}>
            <FieldLabel htmlFor="public-email">{t("email")}</FieldLabel>
            <Input
              id="public-email"
              type="email"
              autoComplete="email"
              maxLength={254}
              placeholder={t("emailPlaceholder")}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "public-email-error" : undefined}
              {...register("email")}
            />
            <FieldError id="public-email-error" errors={[errors.email]} />
          </Field>
          <Field data-invalid={Boolean(errors.phoneNumber)}>
            <FieldLabel htmlFor="public-phone">{t("phoneNumber")}</FieldLabel>
            <Input
              id="public-phone"
              type="tel"
              autoComplete="tel"
              maxLength={32}
              placeholder={t("phoneNumber")}
              aria-invalid={Boolean(errors.phoneNumber)}
              aria-describedby={
                errors.phoneNumber ? "public-phone-error" : undefined
              }
              {...register("phoneNumber", { deps: ["email"] })}
            />
            <FieldError id="public-phone-error" errors={[errors.phoneNumber]} />
          </Field>
        </div>
        <Field data-invalid={Boolean(errors.message)}>
          <FieldLabel htmlFor="public-message">{t("message")}</FieldLabel>
          <Textarea
            id="public-message"
            rows={5}
            maxLength={5000}
            placeholder={t("message")}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={
              errors.message ? "public-message-error" : undefined
            }
            {...register("message")}
          />
          <FieldError id="public-message-error" errors={[errors.message]} />
        </Field>
        <PublicButton
          type="submit"
          className="self-start"
          disabled={!canSubmit}
        >
          {t(submission.isPending ? "contactSending" : "submit")}
        </PublicButton>
        {canStartNew && (
          <Button
            type="button"
            variant="outline"
            className="self-start"
            disabled={busy}
            onClick={() => {
              submission.discardKey();
              submission.reset();
            }}
          >
            {t("contactStartNew")}
          </Button>
        )}
      </FieldGroup>
    </form>
  );
}
