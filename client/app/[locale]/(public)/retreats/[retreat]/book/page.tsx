import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import {
  readBookingSelection,
  type BookingSelection,
} from "@/features/customer-bookings/booking-selection";
import { CartResume } from "@/features/cart/components/cart-resume";
import { BookingSelectionScreen } from "@/features/customer-bookings/components/booking-selection-screen";
import { getPublicTourByRoute } from "@/features/tours/tours.server";
import { getPathname, redirect } from "@/i18n/navigation";

type BookingPageProps = {
  params: Promise<{ locale: string; retreat: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("publicSite.booking");

  return {
    title: t("details"),
    description: null,
    alternates: null,
    openGraph: null,
    twitter: null,
    robots: { index: false, follow: false },
  };
}

async function SelectedDeparture({
  locale,
  retreat,
  selection,
  fromCart,
}: {
  fromCart: boolean;
  locale: string;
  retreat: string;
  selection?: BookingSelection;
}) {
  const [tour, session] = await Promise.all([
    getPublicTourByRoute(retreat, locale),
    readPageSession(),
  ]);

  if (!tour) {
    notFound();
  }
  if (tour.publicPath !== `/retreats/${retreat}`) {
    return redirect({
      href: {
        pathname: `${tour.publicPath}/book`,
        query: fromCart ? { ...selection, cart: "1" } : selection,
      },
      locale,
    });
  }

  if (!session || session === "renew" || session === "unavailable") {
    return null;
  }

  if (fromCart && selection) {
    return <CartResume selection={selection} slug={tour.slug} />;
  }

  const { userId, fullName, email, phoneNumber } = session.user;

  return (
    <BookingSelectionScreen
      tour={tour}
      selection={selection}
      booker={{ userId, fullName, email, phoneNumber }}
    />
  );
}

export default async function BookingPage({
  params,
  searchParams,
}: BookingPageProps) {
  const [{ locale, retreat }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  setRequestLocale(locale);

  const t = await getTranslations("publicSite.booking");
  const selection = readBookingSelection(query);
  const fromCart = query.cart === "1";
  const next = getPathname({
    href: {
      pathname: `/retreats/${retreat}/book`,
      query: fromCart ? { ...selection, cart: "1" } : selection,
    },
    locale,
  });

  return (
    <div className="page-padding">
      <PageAccess scope="account" next={next}>
        <Suspense
          fallback={
            <p
              className="container grid min-h-72 place-items-center"
              role="status"
            >
              {t("loading")}
            </p>
          }
        >
          <SelectedDeparture
            locale={locale}
            retreat={retreat}
            fromCart={fromCart}
            selection={selection}
          />
        </Suspense>
      </PageAccess>
    </div>
  );
}
