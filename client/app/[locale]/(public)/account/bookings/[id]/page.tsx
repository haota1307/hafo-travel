import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { CustomerBookingDetailScreen } from "@/features/customer-bookings/components/customer-booking-detail-screen";
import { CustomerBookingDetailSchema } from "@/features/customer-bookings/customer-bookings.schema";
import { getPathname } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("customerBookings.detail");

  return {
    title: t("title"),
    description: null,
    alternates: null,
    openGraph: null,
    twitter: null,
    robots: { index: false, follow: false },
  };
}

export default async function CustomerBookingPage({
  params,
}: {
  params: Promise<{ id: string; locale: string }>;
}) {
  const { id, locale } = await params;

  if (!CustomerBookingDetailSchema.shape.id.safeParse(id).success) {
    notFound();
  }

  const session = await readPageSession();
  const next = getPathname({ href: `/account/bookings/${id}`, locale });

  return (
    <div className="page-padding">
      <PageAccess scope="account" next={next}>
        {session && typeof session === "object" && (
          <CustomerBookingDetailScreen
            key={session.user.userId}
            id={id}
            userId={session.user.userId}
          />
        )}
      </PageAccess>
    </div>
  );
}
