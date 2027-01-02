import { randomUUID } from 'node:crypto';

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type { TourLocale } from '@common/constants/tour.constants';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';
import type { SendEmailRequest } from '@common/interfaces/grpc/notification/v1/notification';
import type {
  OutboxEntry,
  OutboxLease,
} from '@common/utils/outbox-worker.util';
import { getProcessId } from '@common/utils/string.util';

import { BookingClock } from '@booking/common/booking-clock';
import {
  REFUND_RECORDED_EMAIL,
  REFUND_VOIDED_EMAIL,
} from '@booking/reservation/domain/booking-email';
import {
  bookingPaymentReminderEmail,
  type BookingPaymentReminder,
} from '@booking/reservation/domain/booking-payment-reminder';
import {
  bookingInAppReminderSchedule,
  bookingPaymentReminderSchedule,
} from '@booking/reservation/repositories/booking-payment-reminder-query';
import { bookingCode } from '@booking/reservation/repositories/booking-query';
import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';

type BookingEmailMessage = { subject: string; text: string };

type BookingEmailOutcome = 'sent' | 'skipped' | 'failed';

export type BookingEmailEntry = OutboxEntry & {
  bookingId: string;
  customerUserId: string;
  locale: TourLocale;
  subject: string;
  body: string;
  processId: string;
  request: SendEmailRequest | null;
  deliveryExpiresAt: Date | null;
  reminderAt: Date | null;
  reminderDepartureId: string | null;
  requiresPaymentCheck: boolean;
  refundNoticeSent: boolean | null;
  eventKey: string;
};

type BookingReminderSchedule = {
  id: string;
  code: string;
  customerUserId: string;
  customerLocale: string;
  departureId: string;
  kind: BookingPaymentReminder;
  dueAt: Date;
  deadline: Date;
};

export async function enqueueBookingEmail(
  manager: EntityManager,
  booking: Pick<Booking, 'id' | 'customerUserId'> & { customerLocale?: string },
  key: string,
  compose: (locale: TourLocale) => BookingEmailMessage,
  processId = getProcessId(),
  reminder?: BookingReminderSchedule,
) {
  if (!booking.customerUserId) {
    return;
  }

  const locale = booking.customerLocale === 'en' ? 'en' : 'vi';
  const { subject, text } = compose(locale);

  await manager.query(
    `INSERT INTO booking_email_outbox
       (id, booking_id, event_key, customer_user_id, locale, subject, body, process_id,
        reminder_at, reminder_departure_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (booking_id, event_key) DO UPDATE
       SET id=excluded.id, customer_user_id = excluded.customer_user_id, locale = excluded.locale,
           subject = excluded.subject, body = excluded.body, process_id = excluded.process_id,
           reminder_at = excluded.reminder_at, reminder_departure_id = excluded.reminder_departure_id,
           available_at = excluded.available_at, outcome = NULL, attempts = 0
       WHERE excluded.reminder_at IS NOT NULL
         AND booking_email_outbox.outcome IN ('skipped', 'failed')
         AND booking_email_outbox.delivery_expires_at IS NULL
         AND (booking_email_outbox.reminder_at, booking_email_outbox.reminder_departure_id)
           IS DISTINCT FROM (excluded.reminder_at, excluded.reminder_departure_id)`,
    [
      randomUUID(),
      booking.id,
      key,
      booking.customerUserId,
      locale,
      subject,
      text,
      processId,
      reminder?.dueAt ?? null,
      reminder?.departureId ?? null,
    ],
  );
}

@Injectable()
export class BookingEmailOutboxRepository {
  constructor(
    private readonly database: DataSource,
    private readonly clock: BookingClock,
  ) {}

  async scheduleReminders() {
    await this.database.transaction(async (manager) => {
      const reminders = await manager.query<BookingReminderSchedule[]>(
        `SELECT booking.id, booking.departure_id AS "departureId",
                ${bookingCode} AS code,
                booking.data->>'customerUserId' AS "customerUserId",
                booking.data->>'customerLocale' AS "customerLocale",
                reminder.kind, reminder.due_at AS "dueAt", reminder.deadline
         ${bookingPaymentReminderSchedule}
         AND NOT EXISTS (
           SELECT 1 FROM booking_email_outbox entry
           WHERE entry.booking_id = booking.id AND entry.event_key = 'payment-reminder:' || reminder.kind
             AND (entry.outcome IS NULL OR entry.outcome = 'sent'
                  OR entry.delivery_expires_at IS NOT NULL
                  OR (entry.reminder_at, entry.reminder_departure_id) = (reminder.due_at, booking.departure_id))
         )
         ORDER BY reminder.due_at, booking.id, reminder.kind LIMIT 100`,
        [this.clock.now()],
      );

      for (const reminder of reminders) {
        await enqueueBookingEmail(
          manager,
          reminder,
          `payment-reminder:${reminder.kind}`,
          (locale) =>
            bookingPaymentReminderEmail(
              reminder.code,
              reminder.kind,
              reminder.deadline,
              locale,
            ),
          undefined,
          reminder,
        );
      }
    });
  }

  async scheduleInAppReminders(
    readPayment: (
      id: string,
      processId: string,
    ) => Promise<{
      paidVnd: number;
      retainedVnd?: number;
      depositPaid: boolean;
    }>,
  ) {
    const candidates = await this.database.query<
      (BookingReminderSchedule & { hasCollections: boolean })[]
    >(
      `SELECT booking.id,booking.departure_id AS "departureId",reminder.kind,reminder.due_at AS "dueAt",
       EXISTS (SELECT 1 FROM booking_collections c WHERE c.booking_id=booking.id) AS "hasCollections"
       ${bookingInAppReminderSchedule}
       AND NOT EXISTS (SELECT 1 FROM booking_payment_notifications n WHERE n.booking_id=booking.id
         AND n.kind=reminder.kind AND n.due_at=reminder.due_at AND n.departure_id=booking.departure_id)
       ORDER BY reminder.due_at,booking.id LIMIT 100`,
      [this.clock.now()],
    );

    for (const candidate of candidates) {
      const processId = getProcessId();
      const payment = candidate.hasCollections
        ? await readPayment(candidate.id, processId)
        : undefined;

      await this.database.transaction(async (manager) => {
        await manager.query('SELECT id FROM bookings WHERE id=$1 FOR UPDATE', [
          candidate.id,
        ]);
        const now = this.clock.now();
        const [reminder] = await manager.query<
          (BookingReminderSchedule & {
            totalVnd: number;
            hasCollections: boolean;
          })[]
        >(
          `SELECT booking.id,${bookingCode} AS code,booking.data->>'customerUserId' AS "customerUserId",
            (booking.data->>'totalVnd')::float8 AS "totalVnd",reminder.kind,reminder.deadline,
            EXISTS (SELECT 1 FROM booking_collections c WHERE c.booking_id=booking.id) AS "hasCollections"
            ${bookingInAppReminderSchedule}
            AND booking.id=$2 AND booking.departure_id=$3 AND reminder.due_at=$4 AND reminder.kind=$5`,
          [
            now,
            candidate.id,
            candidate.departureId,
            candidate.dueAt,
            candidate.kind,
          ],
        );

        if (
          !reminder ||
          (reminder.hasCollections && !payment) ||
          (payment &&
            ((payment.retainedVnd ?? payment.paidVnd) >= reminder.totalVnd ||
              (reminder.kind === 'hold' && payment.depositPaid)))
        ) {
          return;
        }

        const [claimed] = await manager.query(
          'INSERT INTO booking_payment_notifications(booking_id,kind,due_at,departure_id) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING booking_id',
          [
            candidate.id,
            candidate.kind,
            candidate.dueAt,
            candidate.departureId,
          ],
        );

        if (claimed) {
          await notifyBookingOwner(manager, reminder, {
            type: `PAYMENT_${candidate.kind.toUpperCase()}_REMINDER`,
            occurrenceId: [
              candidate.id,
              candidate.departureId,
              candidate.dueAt.toISOString(),
            ].join(':'),
            priority: 'ATTENTION',
            payment: true,
            occurredAt: now,
            processId,
            data: { deadline: reminder.deadline.toISOString() },
          });
        }
      });
    }
  }

  async claim(now: Date, lease: OutboxLease) {
    const [entry] = await this.database.query<BookingEmailEntry[]>(
      `WITH next AS (
         SELECT entry.id, notice.outcome = 'sent' AS refund_notice_sent
         FROM booking_email_outbox entry
         LEFT JOIN booking_email_outbox notice ON notice.booking_id = entry.booking_id
           AND starts_with(entry.event_key, '${REFUND_VOIDED_EMAIL}')
           AND notice.event_key = '${REFUND_RECORDED_EMAIL}' || substr(entry.event_key, ${REFUND_VOIDED_EMAIL.length + 1})
         WHERE entry.outcome IS NULL AND entry.available_at <= $1
           AND (entry.lease_expires_at IS NULL OR entry.lease_expires_at <= $1)
           AND (NOT starts_with(entry.event_key, '${REFUND_VOIDED_EMAIL}') OR notice.outcome IS NOT NULL)
         ORDER BY entry.available_at, entry.id
         LIMIT 1 FOR UPDATE OF entry SKIP LOCKED
       ), claimed AS (
         UPDATE booking_email_outbox entry SET lease_token = $2, lease_expires_at = $3
         FROM next WHERE entry.id = next.id
         RETURNING entry.*, next.refund_notice_sent
       )
       SELECT id, booking_id AS "bookingId", customer_user_id AS "customerUserId",
              event_key AS "eventKey", reminder_departure_id AS "reminderDepartureId",
              locale, subject, body, process_id AS "processId", request, attempts,
              lease_token AS "leaseToken", lease_expires_at AS "leaseExpiresAt",
              delivery_expires_at AS "deliveryExpiresAt", reminder_at AS "reminderAt",
              refund_notice_sent AS "refundNoticeSent",
              (reminder_at IS NOT NULL AND EXISTS (
                SELECT 1 FROM booking_collections collection WHERE collection.booking_id = claimed.booking_id
              )) AS "requiresPaymentCheck"
       FROM claimed`,
      [now, lease.leaseToken, lease.leaseExpiresAt],
    );

    return entry ?? null;
  }

  async current(id: string, leaseToken: string) {
    const rows = await this.database.query<BookingEmailEntry[]>(
      `WITH claimed AS (
SELECT entry.*, notice.outcome = 'sent' AS refund_notice_sent FROM booking_email_outbox entry
LEFT JOIN booking_email_outbox notice ON notice.booking_id = entry.booking_id AND starts_with(entry.event_key, '${REFUND_VOIDED_EMAIL}')
AND notice.event_key = '${REFUND_RECORDED_EMAIL}' || substr(entry.event_key, ${REFUND_VOIDED_EMAIL.length + 1})
WHERE entry.id=$1 AND entry.lease_token=$2 AND entry.outcome IS NULL)
SELECT id, booking_id AS "bookingId", customer_user_id AS "customerUserId",
              event_key AS "eventKey", reminder_departure_id AS "reminderDepartureId",
              locale, subject, body, process_id AS "processId", request, attempts,
              lease_token AS "leaseToken", lease_expires_at AS "leaseExpiresAt",
              delivery_expires_at AS "deliveryExpiresAt", reminder_at AS "reminderAt",
              refund_notice_sent AS "refundNoticeSent",
              (reminder_at IS NOT NULL AND EXISTS (
                SELECT 1 FROM booking_collections collection WHERE collection.booking_id = claimed.booking_id
              )) AS "requiresPaymentCheck"
       FROM claimed`,
      [id, leaseToken],
    );

    return rows.at(0);
  }

  beginSend(
    entry: BookingEmailEntry,
    request: SendEmailRequest,
    deadline: Date,
    payment:
      | { paidVnd: number; retainedVnd?: number; depositPaid: boolean }
      | undefined,
  ) {
    if (entry.eventKey.startsWith(REFUND_RECORDED_EMAIL)) {
      return this.database.transaction(async (manager) => {
        await manager.query(
          'SELECT id FROM bookings WHERE id = $1 FOR NO KEY UPDATE',
          [entry.bookingId],
        );

        const [effective] = await manager.query<{ refund_id: string }[]>(
          `SELECT refund_id FROM booking_refunds
           WHERE booking_id = $1 AND refund_id = $2 AND NOT voided`,
          [entry.bookingId, entry.eventKey.slice(REFUND_RECORDED_EMAIL.length)],
        );

        if (!effective) {
          return 'skipped';
        }

        return this.recordSend(manager, entry, request, deadline);
      });
    }

    if (!entry.reminderAt) {
      return this.recordSend(this.database.manager, entry, request, deadline);
    }

    return this.database.transaction(async (manager) => {
      await manager.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [
        entry.bookingId,
      ]);

      const [eligible] = await manager.query<
        {
          kind: BookingPaymentReminder;
          totalVnd: number;
          deadline: Date;
          hasCollections: boolean;
        }[]
      >(
        `SELECT reminder.kind, reminder.deadline, (booking.data->>'totalVnd')::float8 AS "totalVnd",
                EXISTS (
                  SELECT 1 FROM booking_collections collection WHERE collection.booking_id = booking.id
                ) AS "hasCollections"
         ${bookingPaymentReminderSchedule}
           AND booking.id = $2 AND booking.departure_id = $3
           AND reminder.due_at = $4 AND 'payment-reminder:' || reminder.kind = $5`,
        [
          this.clock.now(),
          entry.bookingId,
          entry.reminderDepartureId,
          entry.reminderAt,
          entry.eventKey,
        ],
      );

      if (!eligible) {
        return 'skipped';
      }

      if (eligible.hasCollections && !payment) {
        throw new ServiceUnavailableException(
          'Payment status changed during reminder validation',
        );
      }

      if (
        payment &&
        ((payment.retainedVnd ?? payment.paidVnd) >= eligible.totalVnd ||
          (eligible.kind === 'hold' && payment.depositPaid))
      ) {
        return 'skipped';
      }

      if (eligible.deadline.getTime() <= this.clock.now().getTime()) {
        return 'skipped';
      }

      return this.recordSend(manager, entry, request, deadline);
    });
  }

  private async recordSend(
    manager: EntityManager,
    entry: BookingEmailEntry,
    request: SendEmailRequest,
    deadline: Date,
  ) {
    const [started] = await manager.query<{ id: string }[]>(
      `WITH started AS (
         UPDATE booking_email_outbox entry
         SET request = coalesce(entry.request, $3::jsonb),
             delivery_expires_at = coalesce(entry.delivery_expires_at, $4)
         FROM bookings booking
         WHERE entry.id = $1 AND entry.lease_token = $2 AND entry.lease_expires_at > statement_timestamp()
           AND (entry.delivery_expires_at IS NULL OR entry.delivery_expires_at > statement_timestamp())
           AND booking.id = entry.booking_id AND booking.data->>'customerUserId' = entry.customer_user_id
         RETURNING entry.id
       ) SELECT id FROM started`,
      [entry.id, entry.leaseToken, JSON.stringify(request), deadline],
    );

    return started ? 'ready' : 'lost';
  }

  async hasLinkedOwner(entry: BookingEmailEntry) {
    const [booking] = await this.database.query<{ id: string }[]>(
      `SELECT id FROM bookings WHERE id = $1 AND data->>'customerUserId' = $2`,
      [entry.bookingId, entry.customerUserId],
    );

    return !!booking;
  }

  finish(
    entry: BookingEmailEntry,
    outcome: BookingEmailOutcome,
    attempt = entry.attempts,
  ) {
    return this.release(entry, attempt, outcome, null);
  }

  retry(entry: BookingEmailEntry, attempt: number, retryAt: Date) {
    return this.release(entry, attempt, null, retryAt);
  }

  private async release(
    entry: BookingEmailEntry,
    attempt: number,
    outcome: BookingEmailOutcome | null,
    retryAt: Date | null,
  ) {
    const [released] = await this.database.query<{ id: string }[]>(
      `WITH released AS (
         UPDATE booking_email_outbox
         SET outcome = $3, available_at = coalesce($4, available_at), attempts = $5,
             lease_token = NULL, lease_expires_at = NULL,
             request = CASE WHEN $3::text IS NULL THEN request ELSE NULL END
         WHERE id = $1 AND lease_token = $2
         RETURNING id
       ) SELECT id FROM released`,
      [entry.id, entry.leaseToken, outcome, retryAt, attempt],
    );

    return !!released;
  }
}
