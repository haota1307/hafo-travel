import { getLocale } from "next-intl/server";
import { dashboardPath } from "@/features/dashboard/sections";
import { PaymentPage } from "@/features/payments/components/payment-page";
import { redirect } from "@/i18n/navigation";

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; record?: string }>;
}) {
  const { tab, record } = await searchParams;

  if (tab === "transactions") {
    return redirect({
      href: dashboardPath("transactions", record),
      locale: await getLocale(),
    });
  }

  return <PaymentPage destination="payments" />;
}
