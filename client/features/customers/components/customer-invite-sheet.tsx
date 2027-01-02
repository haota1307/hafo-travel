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
import {
  invitationCallbacks,
  InvitationFields,
} from "@/features/users/components/user-forms";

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
    mutation.mutate({ form: values, locale }, invitationCallbacks(t, onClose));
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
          <InvitationFields
            register={form.register}
            errors={errors}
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
