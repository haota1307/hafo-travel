"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import type { CatalogTab } from "@/features/dashboard/permissions.generated";

export function CatalogHeading({
  catalog,
  addLabel,
  onCreate,
}: {
  catalog: CatalogTab;
  addLabel: string;
  onCreate?: () => void;
}) {
  const t = useTranslations("catalogs");

  return (
    <PageHeading
      title={t(`tabs.${catalog}`)}
      description={t(`descriptions.${catalog}`)}
      action={
        onCreate && (
          <Button onClick={onCreate}>
            <Plus />
            {addLabel}
          </Button>
        )
      }
    />
  );
}
