import { ConflictException, NotFoundException } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';

import { REFUND_ATTACHMENT_LIMIT } from '@common/constants/refund-attachment.constants';
import type { RefundAttachment } from '@common/interfaces/grpc/payment/v1/payment';

export async function readRefundAttachments(
  database: DataSource | EntityManager,
  refundIds: string[],
) {
  type Row = Omit<RefundAttachment, 'uploadedAt'> & {
    refundId: string;
    uploadedAt: Date;
  };
  const byRefund = new Map<string, RefundAttachment[]>();

  if (!refundIds.length) {
    return byRefund;
  }

  const rows = await database.query<Row[]>(
    `SELECT refund_id AS "refundId", media_id AS "mediaId", name, mime_type AS "mimeType",
        bytes, uploaded_by AS "uploadedBy", uploaded_at AS "uploadedAt"
      FROM payment_refund_attachments
      WHERE refund_id = ANY($1::uuid[]) AND position IS NOT NULL
      ORDER BY position`,
    [refundIds],
  );

  for (const { refundId, uploadedAt, ...attachment } of rows) {
    const files = byRefund.get(refundId) ?? [];
    files.push({ ...attachment, uploadedAt: uploadedAt.toISOString() });
    byRefund.set(refundId, files);
  }

  return byRefund;
}

export async function attachRefundFiles(
  transaction: EntityManager,
  refundId: string,
  attachments: RefundAttachment[],
) {
  if (!attachments.length) {
    return { files: [], previousCount: 0 };
  }

  const existing =
    (await readRefundAttachments(transaction, [refundId])).get(refundId) ?? [];
  const existingIds = new Set(existing.map(({ mediaId }) => mediaId));
  const newFiles = attachments.filter(
    ({ mediaId }) => !existingIds.has(mediaId),
  );

  if (existing.length + newFiles.length > REFUND_ATTACHMENT_LIMIT) {
    throw new ConflictException('REFUND_ATTACHMENT_LIMIT_EXCEEDED');
  }

  for (const [index, file] of newFiles.entries()) {
    const [inserted] = await transaction.query<{ mediaId: string }[]>(
      `INSERT INTO payment_refund_attachments
        (media_id, refund_id, position, name, mime_type, bytes, uploaded_by, uploaded_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (media_id) DO NOTHING RETURNING media_id AS "mediaId"`,
      [
        file.mediaId,
        refundId,
        existing.length + index + 1,
        file.name,
        file.mimeType,
        file.bytes,
        file.uploadedBy,
        file.uploadedAt,
      ],
    );

    if (!inserted) {
      throw new ConflictException(
        `REFUND_ATTACHMENT_ALREADY_LINKED:${file.mediaId}`,
      );
    }
  }

  return {
    files: [...existing, ...newFiles],
    previousCount: existing.length,
  };
}

export async function removeRefundFile(
  transaction: EntityManager,
  refundId: string,
  mediaId: string,
) {
  const files =
    (await readRefundAttachments(transaction, [refundId])).get(refundId) ?? [];
  const removedIndex = files.findIndex((file) => file.mediaId === mediaId);

  if (removedIndex === -1) {
    throw new NotFoundException('Refund attachment not found');
  }

  await transaction.query(
    'UPDATE payment_refund_attachments SET position = NULL WHERE media_id = $1',
    [mediaId],
  );
  files.splice(removedIndex, 1);

  for (const file of files.slice(removedIndex)) {
    await transaction.query(
      'UPDATE payment_refund_attachments SET position = position - 1 WHERE media_id = $1',
      [file.mediaId],
    );
  }

  return files;
}
