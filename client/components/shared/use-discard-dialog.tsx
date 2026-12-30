"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useUnsavedNavigation } from "@/hooks/use-unsaved-navigation";
import { usePortalContainer } from "./portal-container";

type Confirmation = {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
};

export function useDiscardDialog() {
  const container = usePortalContainer();
  const t = useTranslations("dashboard");
  const [action, setAction] = useState<{
    perform: () => void;
    labels?: Confirmation;
  }>();

  const request = useCallback((perform: () => void, labels?: Confirmation) => {
    setAction({ perform, labels });
  }, []);

  const dialog = action && (
    <ConfirmDialog
      portalContainer={container}
      title={action.labels?.title ?? t("discardTitle")}
      description={action.labels?.description ?? t("discardDescription")}
      cancelLabel={action.labels?.cancelLabel ?? t("keepEditing")}
      confirmLabel={action.labels?.confirmLabel ?? t("discardChanges")}
      confirmVariant="destructive"
      onCancel={() => setAction(undefined)}
      onConfirm={() => {
        setAction(undefined);
        action.perform();
      }}
    />
  );

  return { request, dialog };
}

export function useDiscardChanges(dirty: boolean) {
  const { request, dialog } = useDiscardDialog();
  useUnsavedNavigation(dirty, request);

  function leave(perform: () => void) {
    if (dirty) {
      request(perform);
    } else {
      perform();
    }
  }

  return { leave, dialog };
}
