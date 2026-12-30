import type { EntityManager } from 'typeorm';

export async function recordPaymentChange(
  transaction: EntityManager,
  paymentId: string | string[],
  action: 'EXPIRED' | 'SUCCEEDED' | 'CANCELLED',
  actorUserId?: string,
  reason?: string,
) {
  const [change] = await transaction.query<{ performed_at: Date }[]>(
    `INSERT INTO payment_history (payment_id, action, actor_user_id, reason, performed_at)
     SELECT unnest($1::uuid[]), $2, $3, $4, statement_timestamp()
     RETURNING performed_at`,
    [
      Array.isArray(paymentId) ? paymentId : [paymentId],
      action,
      actorUserId,
      reason,
    ],
  );

  return change.performed_at.toISOString();
}
