import { getLocale } from "next-intl/server";
import { HomePage } from "@/features/public-site/pages/home-page";
import { getPublicTours } from "@/features/tours/tours.server";

export default async function Page() {
  const tours = await getPublicTours(await getLocale());

  return <HomePage tours={tours} />;
}
