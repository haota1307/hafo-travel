import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { sagaPermissions, sagaSteps } from '@common/constants/saga-access';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';
import {
  requestGrpcReadData,
  type GrpcCallContext,
} from '@common/utils/rpc.util';

const viewBookings = [
  PERMISSION.UI_DASHBOARD_BOOKINGS,
  PERMISSION.BOOKING_GET_ALL,
];

const viewDeparture = [
  PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
  PERMISSION.DEPARTURE_OPERATION_GET_ALL,
  PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
];
const manageDeparture = [PERMISSION.DEPARTURE_OPERATION_UPDATE];

const policies = new Map<string, { view: PERMISSION[]; handle: PERMISSION[] }>([
  [
    'TRANSACTION',
    {
      view: [PERMISSION.UI_DASHBOARD_TRANSACTIONS, PERMISSION.PAYMENT_READ],
      handle: [PERMISSION.PAYMENT_RECONCILE],
    },
  ],
  [
    'BOOKING_ADJUSTMENT',
    {
      view: [
        ...viewBookings,
        PERMISSION.UI_DASHBOARD_PAYMENTS,
        PERMISSION.PAYMENT_READ,
        PERMISSION.PAYMENT_SYNC,
      ],
      handle: [],
    },
  ],
  [
    'BOOKING_REFUND',
    {
      view: [
        ...viewBookings,
        PERMISSION.UI_DASHBOARD_PAYMENTS,
        PERMISSION.PAYMENT_READ,
      ],
      handle: [PERMISSION.REFUND_CREATE],
    },
  ],
  ['CANCELLATION_CASE', { view: viewDeparture, handle: manageDeparture }],
  ['DEPARTURE', { view: viewDeparture, handle: manageDeparture }],
  ['DEPARTURE_TASK', { view: viewDeparture, handle: manageDeparture }],
  [
    'DEPARTURE_FINANCIAL_TASK',
    {
      view: [
        ...viewDeparture,
        PERMISSION.UI_DASHBOARD_PAYMENTS,
        PERMISSION.PAYMENT_READ,
      ],
      handle: manageDeparture,
    },
  ],
  ['BOOKING', { view: viewBookings, handle: [PERMISSION.BOOKING_CONFIRM] }],
  [
    'BOOKING_CANCELLATION',
    { view: viewBookings, handle: [PERMISSION.BOOKING_CANCEL] },
  ],
  [
    'BOOKING_DEPARTURE',
    { view: viewBookings, handle: [PERMISSION.BOOKING_CHANGE_DEPARTURE] },
  ],
  [
    'CUSTOMER',
    {
      view: [PERMISSION.UI_DASHBOARD_CUSTOMERS, PERMISSION.CUSTOMER_GET_ALL],
      handle: [],
    },
  ],
  [
    'INQUIRY',
    {
      view: [PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_GET_ALL],
      handle: [PERMISSION.INQUIRY_UPDATE],
    },
  ],
]);

export function sagaAlertKind(step: string, action: string) {
  return 'SAGA:' + step + ':' + action;
}

for (const step of sagaSteps) {
  for (const action of ['retry', 'verify'] as const) {
    const required = sagaPermissions(step, action);

    if (required) {
      policies.set(sagaAlertKind(step, action), { view: required, handle: [] });
    }
  }
}

export const staffTargetKinds = [...policies.keys()];

@Injectable()
export class StaffRecipients implements OnModuleInit {
  private bookings: BookingServiceClient;
  private identity: IdentityServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.bookings =
      this.bookingClient.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
    this.identity = this.client.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
  }

  async resolve(
    { target, assigneeUserId, actorUserId, data }: CreateInAppNotificationDto,
    processId: string,
  ) {
    const policy = policies.get(target.kind);

    if (!policy) {
      throw new Error('Unknown staff notification target');
    }

    if (target.kind === 'TRANSACTION' && data.linked === 'true') {
      const assignment = await requestGrpcReadData(
        this.bookings.getReconciliationAssignee,
        { transactionId: target.id },
        { processId, retryOwned: true },
      );
      assigneeUserId = assignment.userId;
    }

    const required = [...policy.view, ...policy.handle];
    const handlers = async (userId?: string) => {
      const { items } = await requestGrpcReadData(
        this.identity.listStaffPermissions,
        { userId, permissions: required },
        { processId, retryOwned: true },
      );

      return new Set(
        items
          .filter(
            ({ administrator }) =>
              userId ||
              !['DEPARTURE_TASK', 'DEPARTURE_FINANCIAL_TASK'].includes(
                target.kind,
              ) ||
              administrator,
          )
          .filter(({ permissions }) =>
            required.every((code) => permissions.includes(code)),
          )
          .map(({ userId }) => userId),
      );
    };

    if (
      assigneeUserId &&
      (await handlers(assigneeUserId)).has(assigneeUserId)
    ) {
      return actorUserId === assigneeUserId ? [] : [assigneeUserId];
    }

    if (target.kind === 'CUSTOMER') {
      return [];
    }

    const eligible = await handlers();

    return [...eligible].filter((id) => id !== actorUserId);
  }

  async hiddenKinds(userId: string, context: GrpcCallContext) {
    const permissions = [
      ...new Set([...policies.values()].flatMap(({ view }) => view)),
    ];
    const { items } = await requestGrpcReadData(
      this.identity.listStaffPermissions,
      { userId, permissions },
      context,
    );
    const granted = new Set(
      items.find((item) => item.userId === userId)?.permissions,
    );

    return [...policies]
      .filter(([, policy]) => !policy.view.every((code) => granted.has(code)))
      .map(([kind]) => kind);
  }
}
