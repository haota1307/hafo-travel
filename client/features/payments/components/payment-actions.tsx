"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { DashboardSheetFooter } from "@/features/dashboard/components/dashboard-sheet";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { getPagePermissions } from "@/features/dashboard/page-permissions";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { Link } from "@/i18n/navigation";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import {
  useCancelPayment,
  useVoidCash,
  type PaymentReader,
} from "../payments.queries";
import {
  paymentReasonSchema,
  type PaymentReason,
  type Payment,
  type PaymentRecord,
  type ReconciliationInput,
} from "../payments.schema";
import { PaymentForm } from "./create-payment";
import { qrUrl, useCopyTransfer } from "./payment-qr";
import { ReissuePayment } from "./reissue-payment";
import { ReconcileTransaction } from "./reconcile-transaction";

export function paymentLinks(record: PaymentRecord, permissions: string[]) {
  const requestId = "transactionId" in record ? record.paymentId : undefined;
  const canOpenRequest = getPagePermissions("payments", permissions).canView;
  const canOpenBooking =
    record.bookingCode &&
    record.referenceId &&
    (!("transactionId" in record) || requestId) &&
    getPagePermissions("bookings", permissions).canView;

  return {
    booking:
      canOpenBooking && record.referenceId
        ? `/dashboard/bookings?record=${encodeURIComponent(record.referenceId)}`
        : undefined,
    request:
      canOpenRequest && requestId
        ? `/dashboard/payments?record=${encodeURIComponent(requestId)}`
        : undefined,
  };
}

export function PaymentActions({
  record,
  reader,
  permissions,
  onView,
  onClose,
  onReissued,
}: {
  record: PaymentRecord;
  reader: PaymentReader;
  permissions: string[];
  onView?: () => void;
  onClose?: () => void;
  onReissued?: (id: string) => void;
}) {
  const dashboard = useTranslations("dashboard");
  const t = useTranslations("dashboard.payment");
  const { container } = useDashboardLayout();
  const [open, setOpen] = useState(false);
  const [reissuing, setReissuing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [reconciliation, setReconciliation] =
    useState<ReconciliationInput["action"]>();
  const requestAccess = usePagePermissions("payments", permissions);
  const receiptAccess = usePagePermissions("transactions", permissions);
  const links = paymentLinks(record, permissions);
  const copy = useCopyTransfer();
  const pendingTransfer =
    onView &&
    record.status === "PENDING" &&
    record.method !== "cash" &&
    record.bankTransfer
      ? record
      : undefined;
  const now = useNow({ updateInterval: pendingTransfer ? 1000 : undefined });
  const hasQr =
    pendingTransfer && Date.parse(pendingTransfer.expiresAt) > now.getTime();
  const canReconcile =
    "transactionId" in record &&
    record.method === "transfer" &&
    record.status === "RECONCILIATION_REQUIRED" &&
    receiptAccess.can("payment.reconcile");
  const canViewRequests = requestAccess.canView;
  const canMatch = canReconcile && canViewRequests && !record.paymentId;
  const canVoid =
    canViewRequests &&
    requestAccess.can("payment.void_cash") &&
    record.method === "cash" &&
    Boolean(record.paymentId) &&
    ("transactionId" in record
      ? record.status === "MATCHED" && !record.cashVoided
      : !onView && record.status === "SUCCEEDED");
  const canReissue =
    !("transactionId" in record) &&
    record.method === "transfer" &&
    record.canReissue &&
    (record.status === "EXPIRED" || record.status === "CANCELLED") &&
    requestAccess.can("payment.create");
  const canCancel =
    !("transactionId" in record) &&
    record.status === "PENDING" &&
    requestAccess.can("payment.cancel");
  const canSwitch =
    canCancel &&
    record.method === "transfer" &&
    !!record.bookingCode &&
    !!record.paymentType &&
    requestAccess.can("payment.collect_cash");

  return (
    <>
      {onView ? (
        <DataTableRowActionsMenu
          actions={[
            { id: "view", label: dashboard("detail") },
            ...(hasQr
              ? [
                  { id: "viewQr", label: t("viewQr") },
                  {
                    id: "download",
                    label: t("download"),
                    render: (
                      <a
                        href={qrUrl(pendingTransfer)}
                        download={pendingTransfer.paymentCode}
                      />
                    ),
                  },
                  { id: "copy", label: t("copy") },
                ]
              : []),
            ...(canReissue ? [{ id: "reissue", label: t("reissue") }] : []),
            ...(links.booking
              ? [
                  {
                    id: "booking",
                    label: t("viewBooking"),
                    render: <Link href={links.booking} />,
                  },
                ]
              : []),
            ...(links.request
              ? [
                  {
                    id: "request",
                    label: t("viewRequest"),
                    render: <Link href={links.request} />,
                  },
                ]
              : []),
            ...(canMatch ? [{ id: "match", label: t("linkedReceipt") }] : []),
            ...(canReconcile
              ? [{ id: "resolve", label: t("resolvedReceipt") }]
              : []),
            ...(canSwitch ? [{ id: "cash", label: t("switchToCash") }] : []),
            ...(canVoid
              ? [{ id: "voidCash", label: t("voidCash"), destructive: true }]
              : []),
            ...(canCancel
              ? [{ id: "cancel", label: t("cancelRequest"), destructive: true }]
              : []),
          ]}
          container={container}
          label={dashboard("viewRecord", {
            name:
              "transactionId" in record
                ? record.transactionId
                : record.paymentCode,
          })}
          onAction={(action) => {
            if (action === "cancel" || action === "voidCash") {
              setOpen(true);
            } else if (action === "match") {
              setReconciliation("confirm");
            } else if (action === "resolve") {
              setReconciliation("resolve");
            } else if (action === "cash") {
              setSwitching(true);
            } else if (action === "reissue") {
              setReissuing(true);
            } else if (action === "copy" && hasQr) {
              void copy(pendingTransfer);
            } else if (action === "view" || action === "viewQr") {
              onView();
            }
          }}
        />
      ) : (
        <DashboardSheetFooter
          onClose={onClose}
          start={
            (canCancel || canVoid) && (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setOpen(true)}
              >
                {t(canVoid ? "voidCash" : "cancelRequest")}
              </Button>
            )
          }
        >
          {canMatch && (
            <Button type="button" onClick={() => setReconciliation("confirm")}>
              {t("linkedReceipt")}
            </Button>
          )}
          {canReconcile && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setReconciliation("resolve")}
            >
              {t("resolvedReceipt")}
            </Button>
          )}
          {canSwitch && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setSwitching(true)}
            >
              {t("switchToCash")}
            </Button>
          )}
          {canReissue && (
            <Button type="button" onClick={() => setReissuing(true)}>
              {t("reissue")}
            </Button>
          )}
        </DashboardSheetFooter>
      )}
      {canReconcile &&
        reconciliation &&
        (reconciliation === "resolve" || canMatch) && (
          <ReconcileTransaction
            action={reconciliation}
            transaction={record}
            reader={reader}
            close={() => setReconciliation(undefined)}
          />
        )}

      {canSwitch && switching && (
        <PaymentForm
          reader={reader}
          cash
          bookingId={record.referenceId}
          replace={record}
          close={() => setSwitching(false)}
          onCreated={(payment) => onReissued?.(payment.paymentId)}
        />
      )}

      {canReissue && reissuing && (
        <ReissuePayment
          reader={reader}
          payment={record}
          close={() => setReissuing(false)}
          onReissued={onReissued}
        />
      )}
      {canVoid && open && record.paymentId && (
        <VoidCashReceipt
          reader={reader}
          paymentId={record.paymentId}
          code={record.paymentCode ?? record.paymentId}
          amount={record.amount}
          close={() => setOpen(false)}
        />
      )}
      {canCancel && open && (
        <CancelPayment
          reader={reader}
          payment={record}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function VoidCashReceipt({
  reader,
  paymentId,
  code,
  amount,
  close,
}: {
  reader: PaymentReader;
  paymentId: string;
  code: string;
  amount: number;
  close: () => void;
}) {
  const t = useTranslations("dashboard.payment");
  const format = useFormatter();
  const cancel = useVoidCash(reader, paymentId);

  return (
    <PaymentCancellationDialog
      title={t("voidCash")}
      description={t("voidCashDescription", {
        code,
        amount: format.number(amount, vndFormatOptions),
      })}
      pending={cancel.isPending}
      close={close}
      submit={async (input) => {
        try {
          const balance = await cancel.mutateAsync(input);

          toast.add({
            type: balance?.remainingVnd === 0 ? "success" : "warning",
            title: !balance
              ? t("voidCashCheck")
              : balance.remainingVnd > 0
                ? t("voidCashBalance", {
                    code: balance.code,
                    amount: format.number(
                      balance.remainingVnd,
                      vndFormatOptions,
                    ),
                  })
                : t("voidCashSuccess", { code }),
          });
          close();
        } catch (error) {
          toast.add({
            type: "error",
            title: t(
              error instanceof HttpError &&
                error.message === "CASH_VOID_REFUND_BALANCE"
                ? "voidCashRefundBalance"
                : "voidCashFailed",
            ),
          });
        }
      }}
    />
  );
}

function CancelPayment({
  reader,
  payment,
  close,
}: {
  reader: PaymentReader;
  payment: Payment;
  close: () => void;
}) {
  const t = useTranslations("dashboard.payment");
  const cancel = useCancelPayment(reader, payment);

  return (
    <PaymentCancellationDialog
      description={t("cancelDescription", { code: payment.paymentCode })}
      pending={cancel.isPending}
      close={close}
      submit={async (input) => {
        try {
          await cancel.mutateAsync(input);
          toast.add({
            type: "success",
            title: t("cancelSuccess", { code: payment.paymentCode }),
          });
          close();
        } catch {
          toast.add({ type: "error", title: t("cancelFailed") });
        }
      }}
    />
  );
}

export function PaymentCancellationDialog({
  title,
  description,
  pending,
  close,
  submit,
}: {
  title?: string;
  description: string;
  pending: boolean;
  close: () => void;
  submit: (input: PaymentReason) => Promise<void>;
}) {
  const t = useTranslations("dashboard.payment");
  const dashboard = useTranslations("dashboard");
  const { container } = useDashboardLayout();
  const {
    register,
    handleSubmit,
    formState: { isValid, isSubmitting, isDirty },
  } = useForm<PaymentReason>({
    mode: "onChange",
    defaultValues: { reason: "" },
    resolver: zodResolver(paymentReasonSchema),
  });
  const id = useId();
  const { leave, dialog } = useDiscardChanges(isDirty);

  return (
    <Dialog
      open
      onOpenChange={(value) => {
        if (!value && !pending) {
          leave(close);
        }
      }}
    >
      <DialogContent portalContainer={container} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title ?? t("cancelRequest")}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {dialog}
        <form className="grid gap-4" onSubmit={handleSubmit(submit)}>
          <Field>
            <FieldLabel htmlFor={id}>
              {t("cancelReason")} <span className="text-destructive">*</span>
            </FieldLabel>
            <Textarea
              id={id}
              required
              disabled={pending}
              {...register("reason")}
            />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => leave(close)}
            >
              {dashboard("cancel")}
            </Button>
            <Button
              variant="destructive"
              type="submit"
              disabled={pending || isSubmitting || !isValid}
            >
              {title ?? t("cancelRequest")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
