"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import {
  FilePreviewLink,
  useImagePreview,
} from "@/components/shared/file-preview-link";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { formatDateTime } from "@/lib/format-date-time";
import { refundsApi } from "../refunds.api";
import { useRemoveRefundAttachment } from "../refunds.queries";
import type { Refund } from "../refunds.schema";

export function RefundAttachmentTable({
  title,
  refund,
  reader,
  permissions,
  bookingContext,
  renderStaff,
}: {
  title?: string;
  refund: Refund;
  reader: BookingReader;
  permissions: string[];
  bookingContext?: string;
  renderStaff: (id: string) => ReactNode;
}) {
  const t = useTranslations("dashboard.refund");
  const { container } = useDashboardLayout();
  const preview = useImagePreview(container);
  const access = usePagePermissions("refunds", permissions);
  const canRemove = access.canCreate && !refund.voidedAt;
  const [removing, setRemoving] = useState<string>();
  const selected = refund.attachments.find((file) => file.mediaId === removing);
  const remove = useRemoveRefundAttachment(reader, refund);

  return (
    <section className="grid min-w-0 gap-2">
      <h3 className="font-semibold">{title ?? t("attachments")}</h3>
      <div className="min-w-0 overflow-hidden rounded-lg border">
        <Table className="min-w-[32rem] table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead>{t("attachmentFile")}</TableHead>
              <TableHead className="w-1/4">{t("attachmentUploader")}</TableHead>
              <TableHead className="w-38">{t("attachmentTime")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {refund.attachments.map((file) => {
              const href = refundsApi.attachmentUrl(
                refund.refundId,
                file.mediaId,
                bookingContext,
              );

              return (
                <TableRow key={file.mediaId}>
                  <TableCell>
                    <FilePreviewLink
                      openImage={preview.openImage}
                      href={href}
                      name={file.name}
                      mimeType={file.mimeType}
                    />
                  </TableCell>
                  <TableCell className="whitespace-normal wrap-anywhere">
                    {renderStaff(file.uploadedBy)}
                  </TableCell>
                  <TableCell>
                    <time dateTime={file.uploadedAt}>
                      {formatDateTime(file.uploadedAt)}
                    </time>
                  </TableCell>
                  <TableCell>
                    <DataTableRowActionsMenu
                      container={container}
                      label={t("actionsFor", { code: file.name })}
                      actions={[
                        {
                          id: "preview",
                          label: t("attachmentPreview"),
                          render: file.mimeType.startsWith(
                            "image/",
                          ) ? undefined : (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                            />
                          ),
                        },
                        {
                          id: "download",
                          label: t("attachmentDownload"),
                          render: (
                            <a
                              href={href + "?download=1"}
                              download={file.name}
                            />
                          ),
                        },
                        ...(canRemove
                          ? [
                              {
                                id: "delete",
                                label: t("attachmentDelete"),
                                destructive: true,
                              },
                            ]
                          : []),
                      ]}
                      onAction={(id) => {
                        if (id === "preview") {
                          preview.openImage({ href, name: file.name });
                        } else if (id === "delete" && canRemove) {
                          setRemoving(file.mediaId);
                        }
                      }}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {preview.dialog}
      {selected && canRemove && (
        <ConfirmDialog
          portalContainer={container}
          title={t("attachmentDeleteTitle")}
          subject={selected.name}
          description={t("attachmentDeleteDescription", { code: refund.code })}
          cancelLabel={t("attachmentCancel")}
          confirmLabel={t("attachmentDelete")}
          confirmVariant="destructive"
          pending={remove.isPending}
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            try {
              await remove.mutateAsync(selected.mediaId);
              setRemoving(undefined);
              toast.add({ type: "success", title: t("attachmentDeleted") });
            } catch {
              toast.add({ type: "error", title: t("attachmentDeleteError") });
            }
          }}
        />
      )}
    </section>
  );
}
