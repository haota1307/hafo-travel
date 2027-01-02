"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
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

export const SheetDraftContext = createContext<{
  register: React.Dispatch<React.SetStateAction<number>>;
  leave: (perform: () => void) => void;
} | null>(null);

export function SheetDraft({ dirty }: { dirty: boolean }) {
  const register = useContext(SheetDraftContext)?.register;

  useLayoutEffect(() => {
    if (register && dirty) {
      register((count) => count + 1);

      return () => register((count) => count - 1);
    }
  }, [dirty, register]);

  return null;
}

export function useSheetDrafts(onClose: () => void, pending: boolean) {
  const [dirtyForms, register] = useState(0);
  const { leave, dialog } = useDiscardChanges(dirtyForms > 0);

  function onOpenChange(open: boolean) {
    if (!open && !pending) {
      leave(onClose);
    }
  }

  return { context: { register, leave }, dialog, onOpenChange };
}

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
  const drafts = useSheetDrafts(onClose, pending);

  if (!container) {
    return null;
  }

  return (
    <Sheet open onOpenChange={drafts.onOpenChange}>
      <SheetContent
        portalContainer={container}
        className={
          wide
            ? "scroll-pb-24 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-[75rem]"
            : "scroll-pb-24 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
        }
      >
        <SheetDraftContext.Provider value={drafts.context}>
          {children}
          {drafts.dialog}
        </SheetDraftContext.Provider>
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

export function SheetCancelButton({
  onClick,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "onClick"> & {
  onClick: () => void;
}) {
  const context = useContext(SheetDraftContext);

  return (
    <Button
      {...props}
      type="button"
      onClick={() => {
        if (context) {
          context.leave(onClick);
        } else {
          onClick();
        }
      }}
    />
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
        <SheetCancelButton
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onClose}
        >
          {t("cancel")}
        </SheetCancelButton>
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
      <SheetCancelButton
        type="button"
        variant="outline"
        onClick={onCancel}
        disabled={pending}
      >
        {t("cancelEdit")}
      </SheetCancelButton>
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
