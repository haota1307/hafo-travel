import { getLocale } from "next-intl/server";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import {
  accessibleCatalogs,
  navigationPath,
} from "@/features/dashboard/sections";
import { redirect } from "@/i18n/navigation";

export default async function CatalogsPage() {
  const session = await readPageSession();

  if (session && typeof session !== "string") {
    const [first] = accessibleCatalogs(session.permissions);

    if (first) {
      return redirect({
        href: navigationPath(first),
        locale: await getLocale(),
      });
    }
  }

  return (
    <PageAccess scope="dashboard" destination="catalogs">
      {null}
    </PageAccess>
  );
}
