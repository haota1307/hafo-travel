import { PERMISSION } from './enum/role.enum';

const payments = [PERMISSION.UI_DASHBOARD_PAYMENTS, PERMISSION.PAYMENT_READ];
const synchronization = [...payments, PERMISSION.PAYMENT_SYNC];
const operations = [
  PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
  PERMISSION.DEPARTURE_OPERATION_GET_ALL,
  PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
  PERMISSION.DEPARTURE_OPERATION_UPDATE,
];

const permissions = new Map<string, PERMISSION[]>([
  ['createPayment', payments],
  ['closePayments', synchronization],
  ['syncBookingLimits', synchronization],
  [
    'settleTransfer',
    [
      PERMISSION.UI_DASHBOARD_TRANSACTIONS,
      PERMISSION.PAYMENT_READ,
      PERMISSION.PAYMENT_RECONCILE,
    ],
  ],
  [
    'confirmSettlement',
    [
      PERMISSION.UI_DASHBOARD_TRANSACTIONS,
      PERMISSION.PAYMENT_READ,
      PERMISSION.PAYMENT_RECONCILE,
    ],
  ],
  [
    'syncRefund',
    [
      PERMISSION.UI_DASHBOARD_REFUNDS,
      PERMISSION.REFUND_READ,
      PERMISSION.PAYMENT_SYNC,
    ],
  ],
  ['completeCancellation', operations],
  ['queueCancellationNotices', operations],
  ['closeDepartureCollections', [...operations, ...synchronization]],
]);

export type SagaAction = 'retry' | 'verify' | 'confirm';

export const sagaSteps = [...permissions.keys()];

export function sagaPermissions(step: string, action: SagaAction) {
  const required = permissions.get(step);

  if (!required || !['retry', 'verify', 'confirm'].includes(action)) {
    return;
  }

  return [
    PERMISSION.UI_DASHBOARD_SAGAS,
    PERMISSION.SAGA_READ,
    action === 'retry' ? PERMISSION.SAGA_RETRY : PERMISSION.SAGA_RESOLVE,
    ...required,
  ];
}
