"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import {
  UserNameFields,
  UserTextField,
} from "@/features/users/components/user-fields";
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
    defaultValues: { firstName: "", lastName: "", email: "" },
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
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetTitle className="text-xl font-semibold">
          {tCustomer("add")}
        </SheetTitle>
        <SheetDescription>{t("inviteDescription")}</SheetDescription>
      </SheetHeader>
      <div className="px-5 pb-6">
        <form noValidate className="grid gap-4" onSubmit={submit}>
          <UserNameFields
            firstName={{
              registration: form.register("firstName"),
              invalid: !!errors.firstName,
            }}
            lastName={{
              registration: form.register("lastName"),
              invalid: !!errors.lastName,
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
          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={mutation.isPending}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {t("sendInvitation")}
            </Button>
          </div>
        </form>
      </div>
    </DashboardSheet>
  );
}
