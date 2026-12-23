"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { FileDropzone } from "@/components/shared/file-dropzone";
import {
  FilePreviewLink,
  useImagePreview,
} from "@/components/shared/file-preview-link";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { HttpError } from "@/lib/http";
import { refundsApi } from "../refunds.api";
import {
  refundAttachmentLimit,
  refundAttachmentMaxBytes,
  refundAttachmentTypes,
} from "../refunds.schema";

type FileError =
  | "attachmentSize"
  | "attachmentType"
  | "attachmentUploadError"
  | "attachmentConfirmError"
  | "attachmentAlreadyLinked";

type PendingFile = {
  id: string;
  file: File;
  mimeType: string;
  previewUrl?: string;
  mediaId?: string;
  error?: FileError;
  uploading: boolean;
};

function mimeTypeFor(file: File) {
  const extension = /\.(jpe?g|png|webp|pdf)$/i
    .exec(file.name)?.[1]
    .toLowerCase();

  switch (extension) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "pdf":
      return "application/pdf";
    default:
      return "";
  }
}

export function useRefundAttachmentUploads(
  bookingId: string,
  limit = refundAttachmentLimit,
  refundId?: string,
) {
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [overLimit, setOverLimit] = useState(false);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const urls = previews.current;

    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function remove(item: PendingFile) {
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
      previews.current.delete(item.previewUrl);
    }

    setFiles((current) => current.filter((file) => file.id !== item.id));
  }

  async function upload(item: PendingFile) {
    setFiles((current) =>
      current.map((file) =>
        file.id === item.id
          ? { ...file, uploading: true, error: undefined }
          : file,
      ),
    );

    try {
      const { mediaId } = await refundsApi.uploadAttachment(
        bookingId,
        item.id,
        item.file,
        item.mimeType,
        refundId,
      );
      setFiles((current) =>
        current.map((file) =>
          file.id === item.id ? { ...file, uploading: false, mediaId } : file,
        ),
      );
    } catch {
      setFiles((current) =>
        current.map((file) =>
          file.id === item.id
            ? { ...file, uploading: false, error: "attachmentUploadError" }
            : file,
        ),
      );
    }
  }

  function select(selection: File[]) {
    if (selection.length > limit - files.length) {
      setOverLimit(true);

      return;
    }

    setOverLimit(false);

    const selected = selection.map((file): PendingFile => {
      const mimeType = mimeTypeFor(file);
      let error: FileError | undefined;

      if (!mimeType || (file.type && file.type !== mimeType)) {
        error = "attachmentType";
      } else if (!file.size || file.size > refundAttachmentMaxBytes) {
        error = "attachmentSize";
      }

      const previewUrl = error
        ? undefined
        : URL.createObjectURL(
            file.type ? file : file.slice(0, file.size, mimeType),
          );

      if (previewUrl) {
        previews.current.add(previewUrl);
      }

      return {
        id: crypto.randomUUID(),
        previewUrl,
        file,
        mimeType,
        error,
        uploading: !error,
      };
    });

    setFiles((current) => [...current, ...selected]);

    for (const file of selected) {
      if (!file.error) {
        void upload(file);
      }
    }
  }

  function markConfirmationError(failure: unknown) {
    if (!(failure instanceof HttpError)) {
      return false;
    }

    const match =
      /^REFUND_ATTACHMENT_(UNAVAILABLE|ALREADY_LINKED):([a-f\d,-]+)$/.exec(
        failure.message,
      );

    if (!match) {
      return false;
    }

    const error =
      match[1] === "ALREADY_LINKED"
        ? "attachmentAlreadyLinked"
        : "attachmentConfirmError";
    const ids = new Set(match[2].split(","));

    setFiles((current) =>
      current.map((file) =>
        ids.has(file.id) ? { ...file, mediaId: undefined, error } : file,
      ),
    );

    return true;
  }

  return {
    files,
    overLimit,
    limit,
    blocked: overLimit || files.some(({ mediaId }) => !mediaId),
    attachmentIds: files.flatMap(({ mediaId }) => (mediaId ? [mediaId] : [])),
    select,
    upload,
    markConfirmationError,
    clearLimit: () => setOverLimit(false),
    remove,
  };
}

export function RefundAttachmentPicker({
  uploads,
  required = false,
  disabled,
}: {
  uploads: ReturnType<typeof useRefundAttachmentUploads>;
  required?: boolean;
  disabled: boolean;
}) {
  const t = useTranslations("dashboard.refund");
  const { container } = useDashboardLayout();
  const preview = useImagePreview(container);

  return (
    <Field>
      <FieldLabel htmlFor="refund-attachments">
        {t("attachments")}{" "}
        {required && <span className="text-destructive">*</span>}
      </FieldLabel>
      <FileDropzone
        id="refund-attachments"
        title={t("attachmentDrop")}
        description={t("attachmentRules", { count: uploads.limit })}
        selectLabel={t("attachmentSelect")}
        required={required}
        multiple
        accept={refundAttachmentTypes.join(",")}
        disabled={disabled || uploads.files.length >= uploads.limit}
        onFiles={uploads.select}
      />
      {uploads.overLimit && (
        <div className="flex items-center justify-between gap-2">
          <FieldError>
            {t("attachmentLimit", { count: uploads.limit })}
          </FieldError>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={uploads.clearLimit}
          >
            {t("attachmentDismiss")}
          </Button>
        </div>
      )}
      {uploads.files.length > 0 && (
        <ul className="grid min-w-0 gap-2">
          {uploads.files.map((item) => (
            <li
              key={item.id}
              className="flex min-w-0 items-center justify-between gap-2 rounded-md border p-2 text-sm"
            >
              <div className="min-w-0">
                {item.previewUrl ? (
                  <FilePreviewLink
                    openImage={preview.openImage}
                    href={item.previewUrl}
                    name={item.file.name}
                    mimeType={item.mimeType}
                    label={t("attachmentPreview")}
                  />
                ) : (
                  <p className="break-all">{item.file.name}</p>
                )}
                {item.uploading && (
                  <p role="status">{t("attachmentUploading")}</p>
                )}
                {item.error && <FieldError>{t(item.error)}</FieldError>}
              </div>
              <div className="flex gap-1">
                {(item.error === "attachmentUploadError" ||
                  item.error === "attachmentConfirmError") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={disabled}
                    onClick={() => void uploads.upload(item)}
                  >
                    {t("attachmentRetry")}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={disabled || item.uploading}
                  onClick={() => uploads.remove(item)}
                >
                  {t("attachmentRemove")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {preview.dialog}
    </Field>
  );
}
