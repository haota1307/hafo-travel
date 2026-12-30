"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { useId, useState } from "react";
import { useTranslations } from "next-intl";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import type { DepartureReader } from "@/features/departures/departures.queries";

import { useReopenDeparture } from "../departure-operations.queries";

export function DepartureReopen({
  reader,
  id,
  completion = false,
}: {
  completion?: boolean;
  reader: DepartureReader;
  id: string;
}) {
  const t = useTranslations("dashboard.departureOperations.reopening");
  const { container } = useDashboardLayout();
  const reasonId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const mutation = useReopenDeparture(reader, id, completion);
  const { leave, dialog } = useDiscardChanges(open && Boolean(reason));
  const title = completion ? t("openCompletion") : t("open");

  return (
    <div>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!mutation.isPending) {
            if (next) {
              setOpen(true);
              setReason("");
              mutation.reset();
            } else {
              leave(() => setOpen(false));
            }
          }
        }}
      >
        <DialogTrigger render={<Button variant="outline" />}>
          {title}
        </DialogTrigger>
        <DialogContent portalContainer={container} showCloseButton={false}>
          {dialog}
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {completion ? t("completionDescription") : t("description")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();

              if (reason.trim()) {
                mutation.mutate(reason.trim(), {
                  onSuccess: () => setOpen(false),
                });
              }
            }}
          >
            <Field>
              <FieldLabel htmlFor={reasonId}>
                {t("reason")}{" "}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
              <Textarea
                id={reasonId}
                required
                maxLength={1000}
                disabled={mutation.isPending}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
            {mutation.isError && (
              <p role="alert" className="text-sm text-destructive">
                {t("error")}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => leave(() => setOpen(false))}
              >
                {t("cancel")}
              </Button>
              <Button
                type="submit"
                disabled={!reason.trim() || mutation.isPending}
              >
                {title}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
