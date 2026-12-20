import type { EntityManager } from 'typeorm';

export async function recordPaymentChange(
  transaction: EntityManager,
  paymentId: string | string[],
  action: 'EXPIRED' | 'SUCCEEDED' | 'CANCELLED',
  actorUserId?: string,
  reason?: string,
) {
  const performedAt = new Date().toISOString();

  await transaction.query(
    `INSERT INTO payment_history (payment_id, action, actor_user_id, reason, performed_at)
     SELECT unnest($1::uuid[]), $2, $3, $4, $5`,
    [
      Array.isArray(paymentId) ? paymentId : [paymentId],
      action,
      actorUserId,
      reason,
      performedAt,
    ],
  );

  return performedAt;
}
