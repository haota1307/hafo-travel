"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PublicButton } from "@/features/public-site/components/public-button";
import { usePublicPortalContainer } from "@/features/public-site/components/public-experience";
import {
  customerBookingsQueryKeys,
  useCreateCustomerBookingPayment,
  useCurrentCustomerBookingPayment,
  useRetryCheckout,
  useUpdateCustomerBookingPayment,
} from "../customer-bookings.queries";
import {
  isBookingPaymentInProgress,
  type CustomerBookingDetail,
  type CustomerBookingPayment,
  type CustomerBookingPaymentAction,
} from "../customer-bookings.schema";
import { CustomerBookingPaymentTracker } from "./customer-booking-payment";
import { CustomerBookingTransferReview } from "./customer-booking-transfer-review";

export function CustomerBookingPaymentContinuation({
  booking,
  userId,
}: {
  booking: CustomerBookingDetail;
  userId: string;
}) {
  const t = useTranslations("customerBookings.continuePayment");
  const checkout = useTranslations("publicSite.booking");
  const portalContainer = usePublicPortalContainer();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const { id } = booking;
  const current = useCurrentCustomerBookingPayment(userId, id);
  const retry = useRetryCheckout(userId, id);
  const create = useCreateCustomerBookingPayment(id, userId);
  const update = useUpdateCustomerBookingPayment(userId, id);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [switched, setSwitched] = useState(false);
  const [failed, setFailed] = useState(false);
  const { payment, canCreate, canReissue, canSwitchToFull } =
    current.data ?? {};
  const transferNeedsReview = current.data
    ? current.data.transferNeedsReview
    : booking.transferNeedsReview;
  const busy = create.isPending || update.isPending;
  const currentPayment =
    payment && current.data
      ? { booking: current.data.booking, payment, transferNeedsReview }
      : undefined;
  const [lastCurrent, setLastCurrent] = useState<typeof current.data>();
  const [tracked, setTracked] = useState<CustomerBookingPayment>();

  if (current.data !== lastCurrent) {
    setLastCurrent(current.data);

    if (
      currentPayment ||
      current.data?.paymentNotice ||
      current.data?.transferNeedsReview
    ) {
      setTracked(currentPayment);
    }
  }

  const displayedPayment = currentPayment ?? tracked;

  const checkStatus = useCallback(
    (status: CustomerBookingPayment["payment"]["status"]) => {
      if (!isBookingPaymentInProgress(status)) {
        void queryClient.invalidateQueries({
          queryKey: customerBookingsQueryKeys.currentPayment(
            userId,
            locale,
            id,
          ),
        });
      }

      if (status === "EXPIRED" || status === "CANCELLED") {
        setTracked(undefined);
      }

      if (status === "CANCELLED") {
        void queryClient.invalidateQueries({
          queryKey: ["customer-bookings", userId],
        });
      }
    },
    [queryClient, userId, locale, id],
  );

  function showPayment(result: CustomerBookingPayment) {
    setFailed(false);
    queryClient.setQueryData(
      customerBookingsQueryKeys.currentPayment(userId, locale, id),
      result,
    );
    void current.refetch();
  }

  function showError() {
    setFailed(true);
    void current.refetch();
  }

  function changePayment(action: CustomerBookingPaymentAction) {
    if (!payment || busy) {
      return;
    }

    update.mutate(
      { paymentId: payment.id, action },
      {
        onSuccess: (result) => {
          setConfirmSwitch(false);
          setSwitched(action === "switch-to-full");
          showPayment(result);
        },
        onError: () => {
          setConfirmSwitch(false);
          showError();
        },
      },
    );
  }

  if (current.data?.paymentNotice) {
    return (
      <Card>
        <CardContent role="status">
          {checkout(current.data.paymentNotice)}
        </CardContent>
      </Card>
    );
  }

  if (
    !current.isError &&
    !current.data?.paymentCreating &&
    !displayedPayment &&
    !canCreate &&
    !failed &&
    !transferNeedsReview
  ) {
    return null;
  }

  return (
    <Card>
      <CardContent className="grid gap-4">
        {current.data?.paymentCreating && (
          <p role="status">{checkout("paymentCreating")}</p>
        )}
        {switched && payment && <p role="status">{t("discardPreviousQr")}</p>}
        {!displayedPayment && transferNeedsReview && (
          <CustomerBookingTransferReview code={booking.code} />
        )}
        {displayedPayment && (
          <CustomerBookingPaymentTracker
            key={displayedPayment.payment.id}
            initialPayment={displayedPayment}
            userId={userId}
            placement="booking-detail"
            onStatusChange={checkStatus}
          />
        )}
        {(failed ||
          current.isError ||
          (current.data?.paymentCreating && retry.isError)) && (
          <p role="alert" className="text-destructive">
            {t("error")}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {current.data?.paymentCreating ? (
            <PublicButton
              type="button"
              disabled={retry.isPending}
              onClick={() => retry.mutate()}
            >
              {checkout("retryPayment")}
            </PublicButton>
          ) : (
            current.isError && (
              <PublicButton
                type="button"
                onClick={() => void current.refetch()}
              >
                {t("retry")}
              </PublicButton>
            )
          )}
          {canCreate && (
            <PublicButton
              type="button"
              disabled={busy}
              onClick={() =>
                create.mutate("full", {
                  onSuccess: showPayment,
                  onError: showError,
                })
              }
            >
              {t("payFull")}
            </PublicButton>
          )}
          {canReissue && (
            <PublicButton
              type="button"
              disabled={busy}
              onClick={() => changePayment("reissue")}
            >
              {t("reissue")}
            </PublicButton>
          )}
          {canSwitchToFull && (
            <Dialog open={confirmSwitch} onOpenChange={setConfirmSwitch}>
              <DialogTrigger
                render={
                  <PublicButton
                    type="button"
                    variant="outline"
                    disabled={busy}
                  />
                }
              >
                {t("switchToFull")}
              </DialogTrigger>
              <DialogContent portalContainer={portalContainer}>
                <DialogTitle>{t("switchToFull")}</DialogTitle>
                <DialogDescription>{t("checkBeforeSwitch")}</DialogDescription>
                <DialogFooter>
                  <PublicButton
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setConfirmSwitch(false)}
                  >
                    {t("keepDeposit")}
                  </PublicButton>
                  <PublicButton
                    type="button"
                    disabled={busy}
                    onClick={() => changePayment("switch-to-full")}
                  >
                    {t("confirmSwitch")}
                  </PublicButton>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
