import { RESTRICTED_DEPARTURE_TASK_KINDS } from '@common/constants/departure-operation.constants';
import { Controller } from '@nestjs/common';
import { isISO8601, isUUID } from 'class-validator';
import { ACCOUNT_ID_PATTERN } from '@common/constants/identity-list-sort.constants';

import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';
import {
  KafkaCommand,
  KafkaRetryableError,
  type KafkaMessageContext,
} from '@common/kafka';
import { createInAppNotification } from '@common/notification-delivery/topic';
import { TIME_HH_MM_PATTERN } from '@common/utils/date.util';
import { accountNotification } from '@notification/consumers/account-notification';
import { InboxService } from '@notification/services/inbox.service';
import {
  sagaAlertKind,
  staffTargetKinds,
} from '@notification/services/staff-recipients';

const caseActions = new Map([
  ['CANCELLATION_CASE_OPENED', 'ASSIGN'],
  ['CANCELLATION_CASE_ASSIGNED', 'ASSIGN'],
  ['CANCELLATION_CASE_COMPLETED', 'COMPLETE'],
  ['CANCELLATION_CHANGE_REQUESTED', 'REMIND'],
  ['CANCELLATION_REFUND_REQUESTED', 'REMIND'],
  ['CANCELLATION_RESPONSE_CLOSED', 'RESCHEDULE'],
]);

const operationActions = new Map([
  ['DEPARTURE_ASSIGNED', 'ASSIGN'],
  ['DEPARTURE_UNASSIGNED', 'UNASSIGN'],
  ['DEPARTURE_COMPLETED', 'COMPLETE'],
  ['DEPARTURE_TASK_ASSIGNED', 'ASSIGN'],
  ['DEPARTURE_TASK_RESCHEDULED', 'RESCHEDULE'],
  ['DEPARTURE_TASK_COMPLETED', 'COMPLETE'],
  ['DEPARTURE_TASK_UPCOMING', 'REMIND'],
  ['DEPARTURE_TASK_DUE', 'REMIND'],
  ['DEPARTURE_TASK_OVERDUE', 'REMIND'],
]);

const inquiryActions = new Map([
  ['INQUIRY_CREATED', 'OPEN'],
  ['INQUIRY_ASSIGNED', 'ASSIGN'],
  ['INQUIRY_UNASSIGNED', 'UNASSIGN'],
  ['INQUIRY_CLOSED', 'COMPLETE'],
  ['INQUIRY_FOLLOW_UP', 'REMIND'],
  ['INQUIRY_RESCHEDULED', 'RESCHEDULE'],
]);

function validatedCommand(
  command: CreateInAppNotificationDto,
  source: string,
  key: string,
): CreateInAppNotificationDto {
  const { type, target, data, recipientUserId } = command;

  if (target.id !== key) {
    throw new Error('Invalid notification key');
  }

  if (
    source === 'booking' &&
    type === 'SAGA_INTERVENTION_REQUIRED' &&
    target.kind === 'SAGA' &&
    command.priority === 'ATTENTION' &&
    isUUID(key, 4) &&
    command.occurrenceId.startsWith(key + ':') &&
    /^[1-9]\d*$/.test(command.occurrenceId.slice(key.length + 1)) &&
    !recipientUserId &&
    !command.assigneeUserId &&
    !command.actorUserId &&
    !command.work &&
    typeof data.step === 'string' &&
    (data.action === 'retry' || data.action === 'verify')
  ) {
    const kind = sagaAlertKind(data.step, data.action);

    if (staffTargetKinds.includes(kind)) {
      return {
        ...command,
        target: { kind, id: key },
        data: { step: data.step, action: data.action },
      };
    }
  }

  if (
    source === 'payment' &&
    target.kind === 'TRANSACTION' &&
    isUUID(key, 4) &&
    command.occurrenceId === key &&
    command.priority === 'ATTENTION' &&
    !recipientUserId &&
    !command.assigneeUserId &&
    command.work?.key === 'reconciliation:' + key
  ) {
    if (
      type === 'TRANSACTION_RECONCILIATION_REQUIRED' &&
      command.work.action === 'OPEN' &&
      command.work.version === 1 &&
      /^[1-9]\d*$/.test(data.amountVnd)
    ) {
      return {
        ...command,
        data: {
          amountVnd: data.amountVnd,
          linked: data.linked === 'true' ? 'true' : 'false',
        },
      };
    }
    if (
      type === 'TRANSACTION_RECONCILED' &&
      command.work.action === 'COMPLETE' &&
      command.work.version === 2 &&
      command.actorUserId
    ) {
      return { ...command, data: {} };
    }
  }

  if (
    source === 'booking' &&
    !recipientUserId &&
    isUUID(key, 4) &&
    isUUID(command.occurrenceId, 4) &&
    command.work &&
    command.work.action === operationActions.get(type) &&
    typeof data.departureCode === 'string' &&
    data.departureCode &&
    (!['ASSIGN', 'REMIND'].includes(command.work.action) ||
      command.assigneeUserId)
  ) {
    if (
      target.kind === 'DEPARTURE' &&
      !type.startsWith('DEPARTURE_TASK_') &&
      command.work.key === 'departure:' + key
    ) {
      return { ...command, data: { departureCode: data.departureCode } };
    }

    if (
      target.kind === 'DEPARTURE_TASK' &&
      type.startsWith('DEPARTURE_TASK_') &&
      isUUID(data.taskId, 4) &&
      command.work.key === 'task:' + data.taskId &&
      isISO8601(data.dueDate) &&
      typeof data.taskKind === 'string'
    ) {
      const kind = RESTRICTED_DEPARTURE_TASK_KINDS.includes(data.taskKind)
        ? 'DEPARTURE_FINANCIAL_TASK'
        : 'DEPARTURE_TASK';

      return {
        ...command,
        target: { kind, id: key },
        data: {
          departureCode: data.departureCode,
          taskId: data.taskId,
          dueDate: data.dueDate,
        },
      };
    }
  }

  if (source === 'identity' && !command.work) {
    return accountNotification(command, key);
  }

  if (
    source === 'identity' &&
    target.kind === 'CUSTOMER' &&
    ACCOUNT_ID_PATTERN.test(key) &&
    command.priority === 'NORMAL' &&
    command.work?.key === 'support:' + key &&
    isUUID(command.occurrenceId, 4) &&
    !recipientUserId &&
    ((command.work.action === 'ASSIGN' &&
      type === 'CUSTOMER_SUPPORT_ASSIGNED' &&
      command.assigneeUserId) ||
      (command.work.action === 'UNASSIGN' &&
        type === 'CUSTOMER_SUPPORT_UNASSIGNED' &&
        !command.assigneeUserId)) &&
    typeof data.name === 'string' &&
    data.name.trim()
  ) {
    return {
      ...command,
      target: { kind: 'CUSTOMER', id: key },
      data: { name: data.name },
    };
  }

  if (
    source === 'booking' &&
    target.kind === 'INQUIRY' &&
    command.priority === 'NORMAL' &&
    command.work?.key === 'inquiry:' + key &&
    command.work.action === inquiryActions.get(type) &&
    (type !== 'INQUIRY_ASSIGNED' || command.assigneeUserId) &&
    (type === 'INQUIRY_CREATED'
      ? command.occurrenceId === key
      : isUUID(command.occurrenceId, 4)) &&
    isUUID(key, '4') &&
    !recipientUserId &&
    typeof data.name === 'string' &&
    data.name.trim()
  ) {
    return {
      ...command,
      target: { kind: target.kind, id: key },
      data: { name: data.name },
    };
  }

  if (
    source === 'booking' &&
    isUUID(key, 4) &&
    typeof data.bookingCode === 'string' &&
    data.bookingCode
  ) {
    const { bookingCode } = data;
    const { work, occurrenceId, priority } = command;
    const { kind } = target;

    if (
      kind === 'CUSTOMER_DEPARTURE_CANCELLATION' &&
      priority === 'URGENT' &&
      recipientUserId &&
      !work &&
      type === 'DEPARTURE_CANCELLED' &&
      isUUID(data.departureId, 4) &&
      occurrenceId === key + ':' + data.departureId &&
      typeof data.departureCode === 'string' &&
      data.departureCode &&
      [
        'hold_cancelled',
        'cancellation_approved',
        'change_requested',
        'awaiting_choice',
      ].includes(data.outcome)
    ) {
      return {
        ...command,
        data: {
          bookingCode,
          departureId: data.departureId,
          departureCode: data.departureCode,
          outcome: data.outcome,
        },
      };
    }

    if (
      kind === 'CANCELLATION_CASE' &&
      priority === 'ATTENTION' &&
      !recipientUserId &&
      isUUID(data.bookingId, 4) &&
      isUUID(occurrenceId, 4) &&
      work?.key === 'case:' + key + ':' + data.bookingId &&
      work.action === caseActions.get(type)
    ) {
      return { ...command, data: { bookingCode, bookingId: data.bookingId } };
    }

    if (
      recipientUserId &&
      !work &&
      kind === 'CUSTOMER_MEETING' &&
      priority === 'NORMAL' &&
      occurrenceId.startsWith(key + ':')
    ) {
      if (type === 'DEPARTURE_ITINERARY_CHANGED') {
        return { ...command, data: { bookingCode } };
      }

      if (
        ['DEPARTURE_REMINDER', 'DEPARTURE_MEETING_CHANGED'].includes(type) &&
        isISO8601(data.meetingDate) &&
        TIME_HH_MM_PATTERN.test(data.meetingTime) &&
        typeof data.locationName === 'string' &&
        data.locationName.trim()
      ) {
        return {
          ...command,
          data: {
            bookingCode,
            meetingDate: data.meetingDate,
            meetingTime: data.meetingTime,
            locationName: data.locationName,
            ...(typeof data.locationNameEn === 'string' &&
              data.locationNameEn.trim() && {
                locationNameEn: data.locationNameEn,
              }),
          },
        };
      }
    }

    if (
      !recipientUserId &&
      !command.assigneeUserId &&
      !work &&
      kind === 'BOOKING_ADJUSTMENT' &&
      type === 'PAYMENT_ADJUSTMENT_REQUIRED' &&
      priority === 'ATTENTION' &&
      isUUID(occurrenceId, 4)
    ) {
      return { ...command, data: { bookingCode } };
    }
    if (
      !recipientUserId &&
      kind === 'BOOKING_REFUND' &&
      priority === 'ATTENTION' &&
      isUUID(occurrenceId, 4) &&
      work?.key === 'refund:' + key &&
      ((type === 'REFUND_REQUIRED' && work.action === 'OPEN') ||
        (type === 'REFUND_COMPLETED' && work.action === 'COMPLETE'))
    ) {
      return { ...command, data: { bookingCode } };
    }

    if (!recipientUserId && !command.assigneeUserId && priority === 'NORMAL') {
      if (
        !work &&
        type === 'BOOKING_CREATED' &&
        kind === 'BOOKING' &&
        occurrenceId === key
      ) {
        return { ...command, data: { bookingCode } };
      }

      if (
        ['BOOKING_CANCELLATION', 'BOOKING_DEPARTURE'].includes(kind) &&
        work?.key === 'booking-request:' + occurrenceId &&
        isUUID(occurrenceId, 4) &&
        data.requestId === occurrenceId &&
        ((work.action === 'OPEN' && type === kind + '_REQUESTED') ||
          (work.action === 'COMPLETE' && type === kind + '_CLOSED'))
      ) {
        return { ...command, data: { bookingCode, requestId: occurrenceId } };
      }
    }

    if (
      recipientUserId &&
      !work &&
      priority === 'NORMAL' &&
      kind === 'CUSTOMER_BOOKING'
    ) {
      if (
        ['REFUND_RECORDED', 'REFUND_VOIDED'].includes(type) &&
        isUUID(occurrenceId, 4) &&
        data.refundId === occurrenceId &&
        /^RF-[0-9]+$/.test(data.refundCode) &&
        /^[1-9]\d*$/.test(data.amountVnd)
      ) {
        return {
          ...command,
          data: {
            bookingCode,
            refundId: occurrenceId,
            refundCode: data.refundCode,
            amountVnd: data.amountVnd,
          },
        };
      }
      if (occurrenceId === key) {
        if (type === 'BOOKING_HELD' && isISO8601(data.holdExpiresAt)) {
          return {
            ...command,
            data: { bookingCode, holdExpiresAt: data.holdExpiresAt },
          };
        }

        if (
          [
            'BOOKING_CONFIRMED',
            'BOOKING_HOLD_EXPIRED',
            'TOUR_REVIEW_INVITATION',
          ].includes(type)
        ) {
          return { ...command, data: { bookingCode } };
        }

        if (
          type === 'BOOKING_CANCELLED' &&
          typeof data.reason === 'string' &&
          data.reason
        ) {
          return { ...command, data: { bookingCode, reason: data.reason } };
        }
      }

      if (isUUID(occurrenceId, 4)) {
        if (
          type === 'BOOKING_DEPARTURE_CHANGED' &&
          isISO8601(data.departureDate) &&
          /^-?\d+$/.test(data.priceDifferenceVnd)
        ) {
          return {
            ...command,
            data: {
              bookingCode,
              departureDate: data.departureDate,
              priceDifferenceVnd: data.priceDifferenceVnd,
            },
          };
        }

        if (
          /^BOOKING_(CANCELLATION|DEPARTURE)_(REJECTED|EXPIRED)$/.test(type) &&
          data.requestId === occurrenceId
        ) {
          return { ...command, data: { bookingCode, requestId: occurrenceId } };
        }
      }
    }

    if (recipientUserId && !work && kind === 'CUSTOMER_PAYMENT') {
      if (
        priority === 'NORMAL' &&
        [
          'BOOKING_PAID_CONFIRMED',
          'BOOKING_DEPOSIT_CONFIRMED',
          'BOOKING_PAID',
          'BOOKING_DEPOSIT',
        ].includes(type) &&
        isUUID(occurrenceId, 4) &&
        /^[1-9]\d*$/.test(data.amountVnd)
      ) {
        return { ...command, data: { bookingCode, amountVnd: data.amountVnd } };
      }

      if (
        priority === 'ATTENTION' &&
        [
          'PAYMENT_HOLD_REMINDER',
          'PAYMENT_DEPARTURE_REMINDER',
          'PAYMENT_BALANCE_REMINDER',
        ].includes(type) &&
        occurrenceId.startsWith(key + ':') &&
        isISO8601(data.deadline)
      ) {
        return { ...command, data: { bookingCode, deadline: data.deadline } };
      }
    }
  }

  throw new Error('Invalid notification command');
}

@Controller()
export class InboxConsumer {
  constructor(private readonly inbox: InboxService) {}

  @KafkaCommand(createInAppNotification)
  async receive(
    payload: CreateInAppNotificationDto,
    { metadata, key }: KafkaMessageContext,
  ) {
    const command = validatedCommand(payload, metadata.source, key);

    try {
      await this.inbox.receive(command, metadata);
    } catch (cause) {
      throw new KafkaRetryableError('Could not persist notification', {
        cause,
      });
    }
  }
}
