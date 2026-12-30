"use client";

import {
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { UserTextField } from "@/features/users/components/user-fields";
import { showInvitationResult } from "@/features/users/components/user-forms";
import { getUserErrorKey } from "@/features/users/users-ui";
import { HttpError } from "@/lib/http";

import { useInviteCustomer } from "../customers.queries";
import { InviteCustomerSchema } from "../customers.schema";

export function CustomerInviteSheet({
  actorId,
  onClose,
}: {
  actorId: string;
  onClose: () => void;
}) {
  const t = useTranslations("users");
  const locale = useLocale();
  const tCustomer = useTranslations("customers");
  const mutation = useInviteCustomer(actorId);
  const form = useForm({
    resolver: zodResolver(InviteCustomerSchema),
    defaultValues: { fullName: "", email: "" },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit((values) => {
    mutation.mutate(
      { form: values, locale },
      {
        onSuccess: (result) => {
          showInvitationResult(result, t);
          onClose();
        },
        onError: (error) => {
          toast.add({
            type: "error",
            title: t(
              error instanceof HttpError && error.status === 409
                ? "errors.emailUsed"
                : getUserErrorKey(error),
            ),
          });
        },
      },
    );
  });

  return (
    <DashboardSheet onClose={onClose} pending={mutation.isPending}>
      <DashboardSheetHeader
        title={tCustomer("add")}
        description={t("inviteDescription")}
      />
      <DashboardSheetBody>
        <form
          noValidate
          className="flex grow shrink-0 flex-col gap-4"
          onSubmit={submit}
        >
          <SheetDraft dirty={form.formState.isDirty} />
          <UserTextField
            name="fullName"
            field={{
              registration: form.register("fullName"),
              invalid: !!errors.fullName,
            }}
            disabled={mutation.isPending}
          />
          <UserTextField
            name="email"
            field={{
              registration: form.register("email"),
              invalid: !!errors.email,
            }}
            disabled={mutation.isPending}
          />
          <DashboardSheetFooter onClose={onClose} pending={mutation.isPending}>
            <Button type="submit" disabled={mutation.isPending}>
              {t("sendInvitation")}
            </Button>
          </DashboardSheetFooter>
        </form>
      </DashboardSheetBody>
    </DashboardSheet>
  );
}
