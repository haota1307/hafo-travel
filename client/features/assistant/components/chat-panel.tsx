import { useState, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import {
  History,
  Maximize,
  MessageCircleMore,
  Minimize,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import {
  PortalContainerContext,
  usePortalContainer,
} from "@/components/shared/portal-container";
import { TooltipButton } from "@/components/shared/tooltip-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { AssistantAvatar, AssistantMascot } from "./assistant-mascot";

export function ChatPanel({
  open,
  onOpenChange,
  onNewChat,
  busy,
  history,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNewChat: () => void;
  busy: boolean;
  history?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("Assistant");
  const portal = usePortalContainer();
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const mobile = useIsMobile();
  const fullscreen = expanded || mobile;
  const mascotSize = mobile ? 80 : 96;

  function toggle(next: boolean) {
    if (!next) {
      setExpanded(false);
    }

    onOpenChange(next);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={toggle}
      modal={fullscreen}
      disablePointerDismissal
    >
      <div
        className="pointer-events-none fixed right-4 bottom-[calc(1rem+var(--site-cookie-height,0px))] z-[1040] grid place-items-center"
        style={{ width: mascotSize, height: mascotSize }}
      >
        {!open && (
          <div
            inert
            aria-hidden="true"
            className="col-start-1 row-start-1 [filter:drop-shadow(0_0_1px_white)_drop-shadow(0_0_2px_white)_drop-shadow(0_4px_6px_rgb(0_0_0/0.3))]"
          >
            <AssistantMascot size={mascotSize} />
          </div>
        )}
        <DialogTrigger
          render={
            <Button
              variant="ghost"
              className={cn(
                "pointer-events-auto relative col-start-1 row-start-1 cursor-pointer rounded-full p-0 transition-colors",
                open
                  ? "size-10 border-border bg-card shadow-lg"
                  : "size-full transition-none hover:bg-transparent",
              )}
              aria-label={t(open ? "close" : "ask")}
            />
          }
        >
          {open ? (
            <X className="size-5" />
          ) : (
            <span className="absolute right-full hidden items-center gap-1.5 rounded-full rounded-br-sm bg-accent px-3 py-2 font-semibold text-primary shadow-lg md:group-hover/button:inline-flex md:group-focus-visible/button:inline-flex">
              <MessageCircleMore />
              {t("ask")}
            </span>
          )}
        </DialogTrigger>
      </div>
      <DialogPortal container={portal}>
        <DialogPrimitive.Popup
          ref={setPanel}
          className={cn(
            "fixed z-[1050] flex flex-col bg-card text-sm text-card-foreground shadow-2xl outline-none",
            fullscreen
              ? "inset-0 h-dvh"
              : "right-4 bottom-[calc(6rem+var(--site-cookie-height,0px))] h-[min(36rem,calc(100dvh-7rem-var(--site-cookie-height,0px)))] w-[29rem] rounded-2xl ring-1 ring-border",
          )}
        >
          <PortalContainerContext value={panel}>
            <div className="flex shrink-0 items-center gap-1 border-b px-3 py-2.5 text-muted-foreground">
              <DialogTitle className="mr-auto flex min-w-0 items-center gap-2">
                <AssistantAvatar />
                <span className="font-semibold text-foreground">
                  {t("mascot")}
                </span>
                <span className="text-xs font-medium max-[370px]:sr-only">
                  {t("title")}
                </span>
              </DialogTitle>
              <Button
                size="sm"
                disabled={busy}
                onClick={onNewChat}
                aria-label={t("new")}
                className="h-8 rounded-full max-[460px]:size-9 max-[460px]:p-0"
              >
                <SquarePen />
                <span className="max-[460px]:sr-only">{t("new")}</span>
              </Button>
              {history}
              {!mobile && (
                <TooltipButton
                  variant="ghost"
                  size="icon"
                  aria-label={t(expanded ? "collapse" : "expand")}
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? <Minimize /> : <Maximize />}
                </TooltipButton>
              )}
              <TooltipButton
                variant="ghost"
                size="icon"
                aria-label={t("close")}
                onClick={() => toggle(false)}
              >
                <X />
              </TooltipButton>
            </div>
            {children}
          </PortalContainerContext>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}

type HistoryItem = { id: string; title: string };

export function ChatHistory({
  items,
  active,
  busy,
  onChange,
  children,
}: {
  items?: HistoryItem[];
  active?: string;
  busy: boolean;
  onChange: (
    action: { id: string; remove: boolean },
    options?: { onSettled: () => void },
  ) => void;
  children: ReactNode;
}) {
  const t = useTranslations("Assistant");
  const [open, setOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<HistoryItem | null>(null);
  const portal = usePortalContainer();

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <LabeledTooltip label={t("history")}>
          <PopoverTrigger
            render={
              <Button variant="ghost" size="icon" aria-label={t("history")} />
            }
          >
            <History />
          </PopoverTrigger>
        </LabeledTooltip>
        <PopoverContent
          portalContainer={portal}
          finalFocus={removeTarget ? false : undefined}
          align="end"
          className="max-h-[min(22rem,65dvh)] max-w-[calc(100vw-2rem)] overflow-y-auto"
        >
          <PopoverTitle>{t("history")}</PopoverTitle>
          {items?.length === 0 && (
            <p className="text-muted-foreground">{t("emptyHistory")}</p>
          )}
          {items?.map(({ id, title }) => (
            <div key={id} className="flex items-center gap-1">
              <Button
                className="min-w-0 flex-1 justify-start aria-current:bg-accent"
                aria-current={id === active ? "true" : undefined}
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setOpen(false);
                  onChange({ id, remove: false });
                }}
              >
                <span className="truncate">{title}</span>
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("remove") + " " + title}
                disabled={busy}
                onClick={() => {
                  setOpen(false);
                  setRemoveTarget({ id, title });
                }}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <div className="border-t pt-2">{children}</div>
        </PopoverContent>
      </Popover>
      {removeTarget && (
        <ConfirmDialog
          portalContainer={portal}
          title={t("removeConfirm")}
          description={t("removeDescription", { title: removeTarget.title })}
          cancelLabel={t("cancel")}
          confirmLabel={t("delete")}
          confirmVariant="destructive"
          pending={busy}
          onCancel={() => setRemoveTarget(null)}
          onConfirm={() =>
            onChange(
              { id: removeTarget.id, remove: true },
              { onSettled: () => setRemoveTarget(null) },
            )
          }
        />
      )}
    </>
  );
}
