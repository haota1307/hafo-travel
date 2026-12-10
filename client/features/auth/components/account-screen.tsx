"use client";

import { useLocale, useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PublicButton } from "@/features/public-site/components/public-button";
import { getPathname } from "@/i18n/navigation";
import { useGetSession, useLogout } from "../auth.queries";
import { signedInPath } from "../route-access";
import { AccountProfileForm } from "./account-profile-form";
import { AuthErrorToast } from "./auth-error-toast";

export function AccountScreen() {
  const t = useTranslations("auth");
  const dashboard = useTranslations("dashboard");
  const publicSite = useTranslations("publicSite");
  const locale = useLocale();
  const session = useGetSession();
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

  const { user, permissions } = session.data;
  const workspaceHref = signedInPath(permissions, locale);

  return (
    <section className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-10 sm:gap-8 sm:px-6 sm:py-14 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <h1 className="h2 lg:col-span-2">{t("account")}</h1>
      <Card className="[--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(7)]">
        <CardHeader>
          <h2 className="h4 text-lg">{t("profile")}</h2>
        </CardHeader>
        <CardContent>
          <AccountProfileForm key={user.userId} user={user} />
        </CardContent>
      </Card>
      <div className="grid content-start gap-3">
        <PublicButton href="/#retreats">
          {publicSite("exploreRetreats")}
        </PublicButton>
        {workspaceHref !== "/" && (
          <PublicButton variant="outline" href={workspaceHref}>
            {dashboard("workspace")}
          </PublicButton>
        )}
        <PublicButton
          type="button"
          variant="destructive"
          withArrow={false}
          disabled={logout.isPending}
          onClick={() =>
            logout.mutate(undefined, {
              onSuccess: () =>
                window.location.replace(getPathname({ locale, href: "/" })),
            })
          }
        >
          {t("signOut")}
        </PublicButton>
      </div>
      {logout.isError && (
        <AuthErrorToast key={logout.submittedAt} message={t("unavailable")} />
      )}
    </section>
  );
}
