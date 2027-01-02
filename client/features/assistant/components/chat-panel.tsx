import type { HistoryAction } from "../use-assistant-conversation";
import { useState, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import {
  History,
  Maximize,
  MessageCircleMore,
  MessageSquare,
  MessageSquareText,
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
                variant="ghost"
                className="h-8 gap-1.5 rounded-full bg-accent px-3 text-primary hover:bg-primary/10 hover:text-primary max-[460px]:size-9 max-[460px]:p-0"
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
}: {
  items?: HistoryItem[];
  active?: string;
  busy: boolean;
  onChange: (
    action: HistoryAction,
    options?: { onSettled: () => void },
  ) => void;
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
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full aria-expanded:bg-accent aria-expanded:text-primary"
                aria-label={t("history")}
              />
            }
          >
            <History />
          </PopoverTrigger>
        </LabeledTooltip>
        <PopoverContent
          portalContainer={portal}
          finalFocus={removeTarget ? false : undefined}
          align="end"
          sideOffset={8}
          className="max-h-[min(26rem,72dvh,var(--available-height))] w-80 max-w-[calc(100vw-1.5rem)] gap-0 overflow-hidden rounded-2xl p-0 shadow-xl shadow-primary/10 ring-primary/10"
        >
          <PopoverTitle className="flex shrink-0 items-center gap-2 px-4 pt-4 pb-2 text-sm font-semibold text-foreground">
            {t("history")}
            {!!items?.length && (
              <span className="rounded-full bg-muted/70 px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                {items.length}
              </span>
            )}
          </PopoverTitle>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-2 pb-2">
            {items?.length === 0 && (
              <p className="px-2 py-4 text-center text-sm text-muted-foreground">
                {t("emptyHistory")}
              </p>
            )}
            {!!items?.length && (
              <ul className="space-y-0.5">
                {items.map(({ id, title }) => {
                  const selected = id === active;
                  const Icon = selected ? MessageSquareText : MessageSquare;

                  return (
                    <li
                      key={id}
                      className={cn(
                        "group/chat flex items-center gap-1 rounded-xl pr-1 transition-colors",
                        selected
                          ? "bg-accent text-primary"
                          : "text-foreground hover:bg-muted/60 focus-within:bg-muted/60",
                      )}
                    >
                      <Button
                        type="button"
                        className="h-10 min-w-0 flex-1 justify-start gap-2.5 rounded-xl pr-0 pl-2.5 text-[0.8125rem] font-normal hover:bg-transparent focus-visible:inset-ring-2 focus-visible:inset-ring-ring focus-visible:ring-0 aria-current:font-semibold pointer-coarse:h-11"
                        aria-current={selected ? "true" : undefined}
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          setOpen(false);
                          onChange({ id, action: "open" });
                        }}
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "size-4",
                            !selected && "text-muted-foreground/75",
                          )}
                        />
                        <span className="truncate">{title}</span>
                      </Button>
                      <TooltipButton
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="size-8 rounded-full text-muted-foreground opacity-0 transition-opacity group-focus-within/chat:opacity-100 group-hover/chat:opacity-100 hover:bg-destructive/10 hover:text-destructive pointer-coarse:size-9 pointer-coarse:opacity-100 [@media(hover:none)]:opacity-100"
                        aria-label={t("remove") + " " + title}
                        disabled={busy}
                        onClick={() => {
                          setOpen(false);
                          setRemoveTarget({ id, title });
                        }}
                      >
                        <Trash2 aria-hidden="true" className="size-3.5" />
                      </TooltipButton>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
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
              { id: removeTarget.id, action: "delete" },
              { onSettled: () => setRemoveTarget(null) },
            )
          }
        />
      )}
    </>
  );
}
