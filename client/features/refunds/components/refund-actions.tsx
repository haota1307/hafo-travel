"use client";

import {
  SheetCancelButton,
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { PaymentCancellationDialog } from "@/features/payments/components/payment-actions";
import { HttpError } from "@/lib/http";
import { useAccountNames } from "@/features/users/use-account-names";

import { useAppendRefundAttachments, useVoidRefund } from "../refunds.queries";
import { refundAttachmentLimit, type Refund } from "../refunds.schema";
import {
  RefundAttachmentPicker,
  useRefundAttachmentUploads,
} from "./refund-attachment-picker";
import { RefundAttachmentTable } from "./refund-attachment-table";

export function RefundActions({
  actorName,
  bookingContext,
  refund,
  reader,
  permissions,
  onView,
  onClose,
  onVoided,
}: {
  actorName?: string;
  bookingContext?: string;
  refund: Refund;
  reader: BookingReader;
  permissions: string[];
  onView?: () => void;
  onClose?: () => void;
  onVoided?: (refund: Refund) => void;
}) {
  const t = useTranslations("dashboard.refund");
  const dashboard = useTranslations("dashboard");
  const { container } = useDashboardLayout();
  const [action, setAction] = useState<"attach" | "void">();
  const mutation = useVoidRefund(reader, refund);
  const access = usePagePermissions("refunds", permissions);
  const canVoid = access.canEdit && !refund.voidedAt;
  const canAttach =
    access.canCreate &&
    !refund.voidedAt &&
    refund.attachments.length < refundAttachmentLimit;

  function close() {
    setAction(undefined);
  }

  return (
    <>
      {onView ? (
        <DataTableRowActionsMenu
          container={container}
          label={t("actionsFor", { code: refund.code })}
          actions={[
            { id: "view", label: dashboard("detail") },
            ...(canAttach ? [{ id: "attach", label: t("attachmentAdd") }] : []),
            ...(canVoid
              ? [{ id: "void", label: t("void"), destructive: true }]
              : []),
          ]}
          onAction={(id) => {
            if (id === "view") {
              onView();
            } else if (id === "attach" || id === "void") {
              setAction(id);
            }
          }}
        />
      ) : (
        <DashboardSheetFooter
          onClose={onClose}
          start={
            canVoid && (
              <Button variant="destructive" onClick={() => setAction("void")}>
                {t("void")}
              </Button>
            )
          }
        >
          {canAttach && (
            <Button onClick={() => setAction("attach")}>
              {t("attachmentAdd")}
            </Button>
          )}
        </DashboardSheetFooter>
      )}
      {action === "attach" && canAttach && (
        <RefundAttachmentsSheet
          actorName={actorName}
          bookingContext={bookingContext}
          permissions={permissions}
          refund={refund}
          reader={reader}
          close={close}
        />
      )}
      {action === "void" && canVoid && (
        <PaymentCancellationDialog
          title={t("void")}
          description={t("voidDescription", { code: refund.code })}
          pending={mutation.isPending}
          close={close}
          submit={async (input) => {
            try {
              const updated = await mutation.mutateAsync(input);
              onVoided?.(updated);
              toast.add({ type: "success", title: t("voidSuccess") });
              close();
            } catch {
              toast.add({ type: "error", title: t("voidError") });
            }
          }}
        />
      )}
    </>
  );
}

function RefundAttachmentsSheet({
  actorName,
  bookingContext,
  permissions,
  refund,
  reader,
  close,
}: {
  actorName?: string;
  bookingContext?: string;
  permissions: string[];
  refund: Refund;
  reader: BookingReader;
  close: () => void;
}) {
  const t = useTranslations("dashboard.refund");
  const limit = refundAttachmentLimit - refund.attachments.length;
  const staff = useAccountNames(
    reader.actorId,
    actorName,
    permissions,
    refund.attachments.map((file) => file.uploadedBy),
  );
  const uploads = useRefundAttachmentUploads(
    refund.bookingId,
    limit,
    refund.refundId,
  );
  const append = useAppendRefundAttachments(reader, refund);
  const error = append.error instanceof HttpError ? append.error.message : "";
  const canSubmit =
    !append.isPending &&
    !uploads.blocked &&
    uploads.attachmentIds.length > 0 &&
    uploads.attachmentIds.length <= limit;

  return (
    <DashboardSheet onClose={close} pending={append.isPending}>
      <SheetDraft dirty={uploads.files.length > 0} />
      <DashboardSheetHeader
        title={t("attachmentAdd")}
        description={refund.code}
      />
      {refund.attachments.length > 0 && (
        <div className="min-w-0 px-5">
          <RefundAttachmentTable
            title={t("attachmentSavedList")}
            refund={refund}
            reader={reader}
            permissions={permissions}
            bookingContext={bookingContext}
            renderStaff={staff.render}
          />
        </div>
      )}
      <form
        className="flex grow shrink-0 flex-col gap-4 px-5"
        onSubmit={(event) => {
          event.preventDefault();

          if (!canSubmit) {
            return;
          }

          append.mutate(uploads.attachmentIds, {
            onSuccess: close,
            onError: (failure) => {
              if (uploads.markConfirmationError(failure)) {
                append.reset();
              }
            },
          });
        }}
      >
        <RefundAttachmentPicker
          uploads={uploads}
          required
          disabled={append.isPending}
        />
        {append.isError && (
          <FieldError>
            {error === "REFUND_ATTACHMENT_LIMIT_EXCEEDED"
              ? t("attachmentLimit", { count: limit })
              : t("attachmentSaveError")}
          </FieldError>
        )}
        <DashboardSheetFooter>
          <SheetCancelButton
            type="button"
            variant="outline"
            disabled={append.isPending}
            onClick={close}
          >
            {t("attachmentCancel")}
          </SheetCancelButton>
          <Button type="submit" disabled={!canSubmit}>
            {t("attachmentSave")}
          </Button>
        </DashboardSheetFooter>
      </form>
    </DashboardSheet>
  );
}
