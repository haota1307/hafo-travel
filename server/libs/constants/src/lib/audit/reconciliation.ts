import { transactionsActions } from './transactions';

const transfer = transactionsActions['transaction.requireReconciliation'];

export const reconciliationActions = {
  'transaction.reconcile': {
    vi: 'Hoàn tất đối soát giao dịch',
    en: 'Reconcile transfer',
    source: 'payment',
    module: 'payments',
    target: 'transaction',
    fields: {
      status: { before: ['RECONCILIATION_REQUIRED'], after: ['RECONCILED'] },
      reason: transfer.fields.reason,
      resolution: { after: ['RESOLVED', 'CONFIRMED'] },
      paymentId: 'id',
    },
    labels: {
      ...transfer.labels,
      RECONCILED: { vi: 'Đã đối soát', en: 'Reconciled' },
      resolution: { vi: 'Cách xử lý', en: 'Resolution' },
      RESOLVED: { vi: 'Đánh dấu đã xử lý', en: 'Marked as resolved' },
      CONFIRMED: {
        vi: 'Xác nhận ghép giao dịch',
        en: 'Payment match confirmed',
      },
    },
  },
} as const;
