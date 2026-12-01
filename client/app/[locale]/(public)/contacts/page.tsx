import { createPublicMetadata } from "@/features/public-site/metadata";
import { ContactsPage } from "@/features/public-site/pages/contacts-page";
import { getTranslations } from "next-intl/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "publicSite" });

  return createPublicMetadata({
    locale,
    title: t("contacts"),
    description: t("metadata.contactsDescription"),
    path: "/contacts",
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ retreat?: string | string[] }>;
}) {
  const { retreat } = await searchParams;

  return (
    <ContactsPage
      retreatSlug={typeof retreat === "string" ? retreat : undefined}
    />
  );
}
