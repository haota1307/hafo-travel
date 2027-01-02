"use client";

import { useState } from "react";
import { ChevronDown, LogOut, Mail, Pencil, Phone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CustomerBookings } from "@/features/customer-bookings/components/customer-bookings";
import type { CustomerBookingsTab } from "@/features/customer-bookings/customer-bookings.schema";
import { PublicButton } from "@/features/public-site/components/public-button";
import { ProfileAvatar } from "@/features/users/components/profile-avatar";
import { getPathname } from "@/i18n/navigation";
import { useGetSession, useLogout } from "../auth.queries";
import type { Session } from "../auth.schema";
import { signedInPath } from "../route-access";
import { AccountProfileForm } from "./account-profile-form";
import { AuthErrorToast } from "./auth-error-toast";

export function AccountScreen({
  bookingsTab,
}: {
  bookingsTab: CustomerBookingsTab;
}) {
  const t = useTranslations("auth");
  const session = useGetSession();
  const locale = useLocale();
  const logout = useLogout();

  if (session.isPending) {
    return (
      <p role="status" className="grid min-h-72 place-items-center text-center">
        {t("loading")}
      </p>
    );
  }
  if (session.isError && !session.data) {
    return (
      <PageError
        status={503}
        className="min-h-72"
        onRetry={() => session.refetch()}
        retrying={session.isFetching}
      />
    );
  }
  if (!session.data) {
    return (
      <div className="grid min-h-72 place-items-center">
        <PublicButton href="/auth/login">{t("signIn")}</PublicButton>
      </div>
    );
  }

  function signOut() {
    logout.mutate(undefined, {
      onSuccess: () =>
        window.location.replace(getPathname({ locale, href: "/" })),
    });
  }

  return (
    <section className="mx-auto grid w-full max-w-7xl items-start gap-6 px-4 py-10 sm:gap-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
      <h1 className="sr-only">{t("account")}</h1>
      <AccountProfile
        session={session.data}
        signOut={signOut}
        signingOut={logout.isPending}
      />
      <CustomerBookings userId={session.data.user.userId} tab={bookingsTab} />
      {logout.isError && (
        <AuthErrorToast key={logout.submittedAt} message={t("unavailable")} />
      )}
    </section>
  );
}

function AccountProfile({
  session,
  signOut,
  signingOut,
}: {
  session: Session;
  signOut: () => void;
  signingOut: boolean;
}) {
  const t = useTranslations("auth");
  const dashboard = useTranslations("dashboard");
  const publicSite = useTranslations("publicSite");
  const locale = useLocale();
  const [profileOpen, setProfileOpen] = useState(false);
  const [editing, setEditing] = useState(false);

  const { user, permissions } = session;
  const editable = user.roles[0].name === "client";
  const workspaceHref = signedInPath(permissions, locale);

  return (
    <section className="grid min-w-0 gap-4 lg:sticky lg:top-[calc(var(--site-header-height,72px)+20px)]">
      <h2>
        <span className="h4 hidden min-h-9 items-center lg:flex">
          {t("profile")}
        </span>
        <Button
          type="button"
          variant="outline"
          aria-expanded={profileOpen}
          aria-controls="account-profile"
          className="h-12 w-full justify-between rounded-xl bg-card px-4 text-base lg:hidden"
          onClick={() => setProfileOpen((open) => !open)}
        >
          {t("profile")}
          <ChevronDown
            aria-hidden="true"
            className="transition-transform group-aria-expanded/button:rotate-180"
          />
        </Button>
      </h2>
      <Card
        id="account-profile"
        className={profileOpen ? undefined : "hidden lg:flex"}
      >
        <CardContent className="grid gap-5 lg:px-5">
          {editing && editable ? (
            <AccountProfileForm
              key={user.userId}
              user={user}
              close={() => setEditing(false)}
            />
          ) : (
            <>
              <div className="flex min-w-0 items-center gap-4">
                <ProfileAvatar image={user.avatar} large />
                <p className="text-lg font-semibold wrap-anywhere">
                  {user.fullName}
                </p>
              </div>
              <div className="grid gap-3 text-muted-foreground">
                <p className="flex items-center gap-3">
                  <Mail aria-hidden="true" className="size-4 shrink-0" />
                  <span className="sr-only">{t("email")}</span>
                  <span className="wrap-anywhere">{user.email}</span>
                </p>
                <p className="flex items-center gap-3">
                  <Phone aria-hidden="true" className="size-4 shrink-0" />
                  <span className="sr-only">{publicSite("phoneNumber")}</span>
                  <span className="wrap-anywhere">
                    {user.phoneNumber || t("profileNoPhone")}
                  </span>
                </p>
              </div>
              {workspaceHref !== "/" && (
                <PublicButton variant="outline" href={workspaceHref}>
                  {dashboard("workspace")}
                </PublicButton>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                {editable && (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil aria-hidden="true" />
                    {t("profileEdit")}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="destructive"
                  className="rounded-full"
                  disabled={signingOut}
                  onClick={signOut}
                >
                  <LogOut aria-hidden="true" />
                  {t("signOut")}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
