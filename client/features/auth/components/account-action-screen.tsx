"use client";

import { useState } from "react";
import { PortalContainerContext } from "@/components/shared/portal-container";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AccountAction } from "../auth.schema";
import { AccountEmailForm } from "./account-email-form";
import { AccountPasswordForm } from "./account-password-form";

const titles = {
  register: "register",
  "forgot-password": "forgot",
  "verify-email": "verify",
  "reset-password": "reset",
  "accept-invitation": "acceptInvitation",
} as const;

export function AccountActionScreen({ action }: { action: AccountAction }) {
  const t = useTranslations("auth");
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const title = t(titles[action]);

  return (
    <section ref={setContainer} className="space-y-6">
      <PortalContainerContext.Provider value={container}>
        <h1 className="text-4xl font-semibold tracking-tight text-primary">
          {title}
        </h1>
        {action === "register" || action === "forgot-password" ? (
          <AccountEmailForm key={action} action={action} />
        ) : (
          <AccountPasswordForm action={action} submitLabel={title} />
        )}
        <Link
          href="/auth/login"
          className="inline-flex text-sm font-medium text-primary hover:underline"
        >
          {t("signIn")}
        </Link>
      </PortalContainerContext.Provider>
    </section>
  );
}
