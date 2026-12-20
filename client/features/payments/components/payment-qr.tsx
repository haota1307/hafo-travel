"use client";

import { Copy, Download } from "lucide-react";
import Image from "next/image";
import { useNow, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { Payment } from "../payments.schema";

export async function copyTransfer(
  payment: Payment,
  clipboard: Pick<Clipboard, "writeText"> = navigator.clipboard,
) {
  const transfer = payment.bankTransfer;

  if (!transfer) {
    throw new Error("QR_UNAVAILABLE");
  }

  await clipboard.writeText(
    [
      transfer.bankCode,
      transfer.accountNumber,
      transfer.accountName,
      `${payment.amount} VND`,
      transfer.transferContent,
    ].join("\n"),
  );
}

export function qrUrl(payment: Payment) {
  return `/api/backend/payments/${encodeURIComponent(payment.paymentId)}/qr`;
}

export function useCopyTransfer() {
  const t = useTranslations("dashboard.payment");

  return async (payment: Payment) => {
    try {
      await copyTransfer(payment);
      toast.add({ type: "success", title: t("copied") });
    } catch {
      toast.add({ type: "error", title: t("copyError") });
    }
  };
}

export function PaymentQr({ payment }: { payment: Payment }) {
  if (
    payment.status !== "PENDING" ||
    payment.method === "cash" ||
    !payment.bankTransfer
  ) {
    return null;
  }

  return <PendingQr payment={payment} />;
}

function PendingQr({ payment }: { payment: Payment }) {
  const t = useTranslations("dashboard.payment");
  const copy = useCopyTransfer();
  const [failed, setFailed] = useState(false);
  const now = useNow({ updateInterval: 1000 });
  const seconds = Math.ceil(
    (Date.parse(payment.expiresAt) - now.getTime()) / 1000,
  );

  if (!(seconds > 0)) {
    return <p role="status">{t("EXPIRED")}</p>;
  }

  const time = [Math.floor(seconds / 60), seconds % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
  const src = qrUrl(payment);

  return (
    <div className="grid justify-items-center gap-3">
      <p role="timer" className="font-medium tabular-nums">
        {t("countdown", { time })}
      </p>
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          {t("qrError")}
        </p>
      ) : (
        <Image
          src={src}
          alt={t("qr")}
          width={280}
          height={280}
          unoptimized
          className="max-w-full rounded-lg border"
          onError={() => setFailed(true)}
        />
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {!failed && (
          <a
            className={buttonVariants({ variant: "outline" })}
            href={src}
            download={payment.paymentCode}
          >
            <Download />
            {t("download")}
          </a>
        )}
        <Button type="button" variant="outline" onClick={() => copy(payment)}>
          <Copy />
          {t("copy")}
        </Button>
      </div>
    </div>
  );
}
