import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountScreen } from "@/features/auth/components/account-screen";
import { PageAccess } from "@/features/auth/components/page-access";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");

  return {
    title: t("account"),
    description: null,
    alternates: null,
    openGraph: null,
    twitter: null,
    robots: { index: false, follow: false },
  };
}

export default function AccountPage() {
  return (
    <div className="page-padding">
      <PageAccess scope="account">
        <AccountScreen />
      </PageAccess>
    </div>
  );
}
