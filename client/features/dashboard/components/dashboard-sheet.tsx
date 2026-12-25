"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { useDashboardLayout } from "./dashboard-layout-context";

export function DashboardSheet({
  children,
  onClose,
  wide = false,
  pending = false,
}: {
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  pending?: boolean;
}) {
  const { container } = useDashboardLayout();

  if (!container) {
    return null;
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !pending) {
          onClose();
        }
      }}
    >
      <SheetContent
        portalContainer={container}
        className={
          wide
            ? "scroll-pb-24 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-[75rem]"
            : "scroll-pb-24 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
        }
      >
        {children}
      </SheetContent>
    </Sheet>
  );
}

export function DashboardSheetHeader({
  description,
  title,
  badge,
  action,
}: {
  description: ReactNode;
  title: ReactNode;
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <SheetHeader className="shrink-0 flex-row flex-wrap items-center gap-3 border-b p-5 pe-12">
      <div className="grid min-w-0 flex-1 gap-1">
        <SheetDescription>{description}</SheetDescription>
        <SheetTitle className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          <span className="min-w-0 [overflow-wrap:anywhere]">{title}</span>
          {badge}
        </SheetTitle>
      </div>
      {action}
    </SheetHeader>
  );
}

export function DashboardSheetBody({ children }: { children: ReactNode }) {
  return (
    <div className="flex grow shrink-0 flex-col gap-4 px-5">{children}</div>
  );
}

export function DashboardSheetFooter({
  start,
  onClose,
  children,
  pending = false,
}: {
  start?: ReactNode;
  onClose?: () => void;
  children?: ReactNode;
  pending?: boolean;
}) {
  const t = useTranslations("dashboard");

  return (
    <div
      data-slot="dashboard-sheet-footer"
      className="sticky bottom-0 z-10 [form>&]:-mx-5 mt-auto flex shrink-0 flex-wrap items-center justify-end gap-2 border-t bg-popover px-5 py-4"
    >
      {start && <div className="me-auto flex flex-wrap gap-2">{start}</div>}
      {onClose && (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onClose}
        >
          {t("cancel")}
        </Button>
      )}
      {children}
    </div>
  );
}

export function DashboardEditFooter({
  start,
  onCancel,
  pending,
  disabled,
}: {
  start?: ReactNode;
  onCancel: () => void;
  pending: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations("dashboard");

  return (
    <DashboardSheetFooter start={start}>
      <Button
        type="button"
        variant="outline"
        onClick={onCancel}
        disabled={pending}
      >
        {t("cancelEdit")}
      </Button>
      <Button type="submit" disabled={pending || disabled}>
        {t("save")}
      </Button>
    </DashboardSheetFooter>
  );
}

export function DetailList({
  items,
}: {
  items: ReadonlyArray<{ label: string; value: ReactNode }>;
}) {
  return (
    <dl className="divide-y rounded-lg border px-3">
      {items.map(({ label, value }) => (
        <div
          key={label}
          className="grid grid-cols-[minmax(6rem,0.8fr)_minmax(0,1.3fr)] items-baseline gap-3 py-2.5"
        >
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-end font-medium whitespace-pre-wrap [overflow-wrap:anywhere]">
            {value == null || value === "" ? "—" : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
