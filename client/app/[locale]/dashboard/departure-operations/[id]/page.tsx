import { getLocale } from "next-intl/server";

import { PageAccess } from "@/features/auth/components/page-access";
import { departureOperationPath } from "@/features/departure-operations/departure-operations.paths";
import { redirect } from "@/i18n/navigation";

async function DepartureOperationRedirect({ id }: { id: string }) {
  const locale = await getLocale();

  return redirect({ href: departureOperationPath(id), locale });
}

export default async function DepartureOperationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <PageAccess scope="dashboard" destination="departure-operations">
      <DepartureOperationRedirect id={id} />
    </PageAccess>
  );
}
