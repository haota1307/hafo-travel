"use client";

import { Fragment, useRef, type ReactElement } from "react";
import { Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type RowAction<ActionId extends string> = {
  id: ActionId;
  label: string;
  render?: ReactElement;
  destructive?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
};

export function DataTableRowActionsMenu<ActionId extends string>({
  actions,
  container,
  label,
  onAction,
}: {
  actions: RowAction<ActionId>[];
  container: HTMLElement | null;
  label: string;
  onAction: (action: ActionId) => void;
}) {
  const selectedAction = useRef<ActionId | null>(null);

  return (
    <DropdownMenu
      modal={false}
      onOpenChangeComplete={(open) => {
        if (!open && selectedAction.current !== null) {
          const action = selectedAction.current;
          selectedAction.current = null;
          onAction(action);
        }
      }}
    >
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 data-popup-open:bg-accent"
            aria-label={label}
          />
        }
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      {container && (
        <DropdownMenuContent
          portalContainer={container}
          align="end"
          className="w-max"
        >
          {actions.map((action, index) => (
            <Fragment key={action.id}>
              {index > 0 &&
                (action.separatorBefore ||
                  (action.destructive && !actions[index - 1].destructive)) && (
                  <DropdownMenuSeparator />
                )}
              <DropdownMenuItem
                render={action.render}
                variant={action.destructive ? "destructive" : "default"}
                disabled={action.disabled}
                onClick={() => {
                  if (!action.render) {
                    selectedAction.current = action.id;
                  }
                }}
              >
                {action.label}
              </DropdownMenuItem>
            </Fragment>
          ))}
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  );
}
