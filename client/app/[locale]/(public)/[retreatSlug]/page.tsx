import { notFound, permanentRedirect } from "next/navigation";
import {
  getPublicTour,
  publicTourRedirectPath,
} from "@/features/tours/tours.server";

type PageProps = {
  params: Promise<{ locale: string; retreatSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { locale, retreatSlug } = await params;
  const tour = await getPublicTour(retreatSlug, locale);

  if (!tour) {
    notFound();
  }

  permanentRedirect(
    publicTourRedirectPath(locale, tour.publicPath, await searchParams),
  );
}
