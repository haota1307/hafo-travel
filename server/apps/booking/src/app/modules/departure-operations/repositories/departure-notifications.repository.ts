import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';
import type { DepartureMeeting } from '@common/interfaces/grpc/booking/v1/booking';
import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type { DepartureNoticeKind } from '@common/constants/departure-operation.constants';
import type {
  OutboxEntry,
  OutboxLease,
} from '@common/utils/outbox-worker.util';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import { BookingClock } from '@booking/common/booking-clock';
import {
  type DepartureNoticeBooking,
  type DepartureNoticeDetails,
} from '@booking/departure-operations/domain/departure-notification';
import {
  dueMeetingReminders,
  findAutomaticReminderCandidates,
  getAutomaticReminderState,
} from '@booking/departure-operations/repositories/automatic-departure-reminder.query';
import { departureManifestBookingCounts } from '@booking/departure-operations/repositories/departure-manifest.repository';
import { appendDepartureOperationHistory } from '@booking/departure-operations/repositories/departure-operation-history.repository';
import {
  departureCode,
  departureDateText,
} from '@booking/departure/repositories/departure.expression';
import { customerRequestProjection } from '@booking/reservation/repositories/booking-customer-request-query';
import { bookingCode } from '@booking/reservation/repositories/booking-query';

const retryableCancellation = `notice.kind='departure_cancelled' AND notice.status='failed'
  AND EXISTS (
    SELECT 1 FROM departure_cancellation_bookings affected
    JOIN bookings booking ON affected.booking_id=booking.id AND booking.departure_id=affected.departure_id
    WHERE affected.departure_id=notice.departure_id AND notice.booking_id=affected.booking_id
      AND (affected.outcome IN ('hold_cancelled','cancellation_approved') OR booking.status IN ('confirmed','pending'))
      AND (NULLIF(trim(booking.data->>'email'),'') IS NOT NULL OR NULLIF(booking.data->>'customerUserId','') IS NOT NULL)
  )`;

const deliveryWindowMs = 23 * 60 * 60_000;
const missingPassengerSeats = `booking.adult_count + booking.child_count + booking.infant_count - counts."completePassengers"`;

type NoticeStatus = 'pending' | 'sent' | 'failed' | 'cancelled';
type TerminalNoticeStatus = Exclude<NoticeStatus, 'pending'>;
type AutomaticReminderState = 'ready' | 'deferred' | 'unavailable';

type NoticeRecord = {
  id: string;
  departureId: string;
  departureCode: string;
  bookingId: string;
  bookingCode: string;
  kind: DepartureNoticeKind;
  reviewInvited?: boolean;
  meetingRevision: number;
  fingerprint: string;
  note: string;
  recipient: string;
  subject: string;
  text: string;
  actorUserId: string | null;
  processId: string;
  status: NoticeStatus;
  deliveryExpiresAt: Date | null;
};

type NoticeInsert = Omit<NoticeRecord, 'id' | 'status' | 'deliveryExpiresAt'>;

export type DepartureNotificationEntry = NoticeRecord & OutboxEntry;

const noticeColumns = `id, departure_id AS "departureId", departure_code AS "departureCode",
  booking_id AS "bookingId", booking_code AS "bookingCode", kind,
  meeting_revision AS "meetingRevision", fingerprint, note, review_invited AS "reviewInvited",
  recipient, subject, body AS text, actor_user_id AS "actorUserId",
  process_id AS "processId", status, delivery_expires_at AS "deliveryExpiresAt"`;

export async function enqueueDepartureNotice(
  manager: EntityManager,
  notice: NoticeInsert,
  occurredAt: Date,
) {
  const id = randomUUID();

  await manager.query(
    `INSERT INTO departure_notifications (id, departure_id, departure_code, booking_id, booking_code,
         kind, meeting_revision, fingerprint, note, recipient, subject, body, actor_user_id,
         process_id, status, requested_at, review_invited)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'pending', $15, $16)`,
    [
      id,
      notice.departureId,
      notice.departureCode,
      notice.bookingId,
      notice.bookingCode,
      notice.kind,
      notice.meetingRevision,
      notice.fingerprint,
      notice.note,
      notice.recipient,
      notice.subject,
      notice.text,
      notice.actorUserId,
      notice.processId,
      occurredAt,
      notice.reviewInvited ?? false,
    ],
  );
  await recordNotificationStatus(
    manager,
    { ...notice, id },
    'pending',
    occurredAt,
  );
}

@Injectable()
export class DepartureNotificationsRepository {
  constructor(
    private readonly database: DataSource,
    private readonly clock: BookingClock,
  ) {}

  async getDeparture(manager: EntityManager, id: string) {
    const [departure] = await manager.query<DepartureNoticeDetails[]>(
      `SELECT departure.id, ${departureCode} AS code, ${departureDateText} AS date,
        departure.operation_status AS "operationStatus", departure.meeting_revision AS "meetingRevision",
        departure.meeting_details AS meeting,
        COALESCE(NULLIF(vi.published_page->>'title', ''), NULLIF(vi.draft_page->>'title', ''), tour.slug) AS "tourTitleVi",
        COALESCE(NULLIF(en.published_page->>'title', ''), NULLIF(vi.published_page->>'title', ''), NULLIF(en.draft_page->>'title', ''), NULLIF(vi.draft_page->>'title', ''), tour.slug) AS "tourTitleEn"
       FROM departures departure
       JOIN tours tour ON tour.id = departure.tour_id
       LEFT JOIN tour_locales vi ON vi.tour_id = tour.id AND vi.locale = 'vi'
       LEFT JOIN tour_locales en ON en.tour_id = tour.id AND en.locale = 'en'
       WHERE departure.id = $1 AND departure.deleted_at IS NULL`,
      [id],
    );

    return departure;
  }

  async lockDeparture(manager: EntityManager, id: string) {
    await manager.query('SELECT id FROM departures WHERE id = $1 FOR UPDATE', [
      id,
    ]);
  }

  async cancellationBooking(
    manager: EntityManager,
    departureId: string,
    bookingId: string,
  ) {
    const [booking] = await manager.query<DepartureNoticeBooking[]>(
      `SELECT booking.id AS "bookingId", ${bookingCode} AS "bookingCode",booking.data->>'name' AS "contactName",booking.data->>'email' AS "contactEmail",
booking.data->>'customerUserId' AS "customerUserId",booking.data->>'customerLocale' AS locale, affected.outcome,affected.retained_vnd::float8 AS "retainedVnd"
FROM departure_cancellation_bookings affected JOIN bookings booking ON booking.id=affected.booking_id
WHERE affected.departure_id=$1 AND affected.booking_id=$2 AND booking.departure_id=$1
AND (affected.outcome IN ('hold_cancelled','cancellation_approved') OR booking.status IN ('confirmed','pending')) FOR UPDATE OF booking`,
      [departureId, bookingId],
    );

    return booking;
  }

  bookings(
    manager: EntityManager,
    departureId: string,
    bookingIds?: string[],
    missingPassengersOnly = false,
    reviewInvited = false,
  ) {
    return manager.query<DepartureNoticeBooking[]>(
      `SELECT booking.id AS "bookingId", ${bookingCode} AS "bookingCode",
        booking.data->>'name' AS "contactName", booking.data->>'email' AS "contactEmail",
        booking.data->>'phoneNumber' AS "contactPhone",
        booking.data->>'customerUserId' AS "customerUserId", booking.data->>'customerLocale' AS locale
        ${reviewInvited ? ', EXISTS (SELECT 1 FROM review_eligible_bookings WHERE booking_id=booking.id) AS "reviewInvited"' : ''}
        ${missingPassengersOnly ? `, ${missingPassengerSeats} AS "missingPassengers", ${customerRequestProjection} AS "customerRequest"` : ''}
       FROM bookings booking
       ${
         missingPassengersOnly
           ? `JOIN departures departure ON departure.id = booking.departure_id
         CROSS JOIN LATERAL (${departureManifestBookingCounts}) AS counts`
           : ''
       }
       WHERE booking.departure_id = $1 AND booking.status = 'confirmed'
         AND ($2::uuid[] IS NULL OR booking.id = ANY($2))
         ${missingPassengersOnly ? `AND ${missingPassengerSeats} > 0` : ''}
       ORDER BY booking.code_number, booking.id`,
      [departureId, bookingIds ?? null],
    );
  }

  async scheduleMeetingReminders(limit: number) {
    return this.database.transaction(async (manager) => {
      const now = this.clock.now();
      const candidates = await manager.query<
        {
          id: string;
          code: string;
          customerUserId: string;
          departureId: string;
          meeting: DepartureMeeting;
        }[]
      >(dueMeetingReminders, [now, limit]);

      for (const booking of candidates) {
        const [claimed] = await manager.query(
          'INSERT INTO booking_meeting_reminders(booking_id,departure_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING booking_id',
          [booking.id, booking.departureId],
        );

        if (claimed) {
          await notifyBookingOwner(manager, booking, {
            type: 'DEPARTURE_REMINDER',
            occurredAt: now,
            occurrenceId: booking.id + ':' + booking.departureId,
            targetKind: 'CUSTOMER_MEETING',
            data: {
              meetingDate: booking.meeting.date,
              meetingTime: booking.meeting.time,
              locationName: booking.meeting.locationName,
              ...(booking.meeting.locationNameEn && {
                locationNameEn: booking.meeting.locationNameEn,
              }),
            },
          });
        }
      }
    });
  }

  automaticReminderCandidates(after: string | null, limit: number) {
    return this.database.query<{ bookingId: string; departureId: string }[]>(
      findAutomaticReminderCandidates,
      [this.clock.now(), after, limit],
    );
  }

  async automaticReminderState(
    manager: EntityManager,
    departureId: string,
    bookingId: string,
    notificationId?: string,
  ): Promise<AutomaticReminderState> {
    const [result] = await manager.query<{ state: AutomaticReminderState }[]>(
      getAutomaticReminderState,
      [this.clock.now(), departureId, bookingId, notificationId ?? null],
    );

    return result?.state ?? 'unavailable';
  }

  duplicates(
    manager: EntityManager,
    id: string,
    kind: DepartureNoticeKind,
    bookingIds: string[],
  ) {
    return manager.query<
      Pick<
        NoticeRecord,
        | 'bookingId'
        | 'fingerprint'
        | 'status'
        | 'meetingRevision'
        | 'subject'
        | 'text'
      >[]
    >(
      `SELECT booking_id AS "bookingId", fingerprint, status, meeting_revision AS "meetingRevision", subject, body AS text
       FROM departure_notifications
       WHERE departure_id = $1 AND booking_id = ANY($3::uuid[])
         AND (kind = $2 OR ($2 = 'manual_reminder' AND kind = 'automatic_reminder'))
         AND status IN ('pending', 'sent')`,
      [id, kind, bookingIds],
    );
  }

  command(
    id: string,
    actorUserId: string,
    requestId: string,
    fingerprint: string,
    handle: (manager: EntityManager) => Promise<number>,
  ) {
    return this.database.transaction(async (manager) => {
      await this.lockDeparture(manager, id);

      const [request] = await manager.query<
        { fingerprint: string; queued: number }[]
      >(
        `SELECT fingerprint, queued FROM departure_notification_requests
         WHERE departure_id = $1 AND actor_user_id = $2 AND request_id = $3`,
        [id, actorUserId, requestId],
      );

      if (request) {
        if (request.fingerprint !== fingerprint) {
          throw new ConflictException('DEPARTURE_NOTIFICATION_REQUEST_REUSED');
        }

        return { queued: request.queued };
      }

      const queued = await handle(manager);

      await manager.query(
        `INSERT INTO departure_notification_requests (departure_id, actor_user_id, request_id, fingerprint, queued)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, actorUserId, requestId, fingerprint, queued],
      );

      return { queued };
    });
  }

  enqueue(manager: EntityManager, notice: NoticeInsert) {
    return enqueueDepartureNotice(manager, notice, this.clock.now());
  }

  async list(id: string) {
    if (!(await this.getDeparture(this.database.manager, id))) {
      throw new NotFoundException('Departure not found');
    }

    const rows = await this.database.query<
      {
        id: string;
        bookingCode: string;
        kind: DepartureNoticeKind;
        recipient: string;
        actorUserId: string | null;
        requestedAt: Date;
        completedAt: Date | null;
        status: NoticeStatus;
        canRetry: boolean;
      }[]
    >(
      `SELECT notice.id, notice.booking_code AS "bookingCode", notice.kind, notice.recipient,
         notice.actor_user_id AS "actorUserId", notice.requested_at AS "requestedAt",
         notice.completed_at AS "completedAt", notice.status,
         (${retryableCancellation}) OR
         (notice.status = 'failed' AND departure.operation_status IN ('preparing','gathering')
           AND CASE WHEN notice.kind = 'missing_passengers' THEN EXISTS (
             SELECT 1 FROM bookings booking
             CROSS JOIN LATERAL (${departureManifestBookingCounts}) AS counts
             WHERE booking.id = notice.booking_id AND booking.departure_id = departure.id
               AND booking.status = 'confirmed' AND ${missingPassengerSeats} > 0
           ) ELSE notice.meeting_revision = departure.meeting_revision END
           AND (notice.delivery_expires_at IS NULL OR notice.delivery_expires_at > now())) AS "canRetry"
       FROM departure_notifications notice JOIN departures departure ON departure.id = notice.departure_id
       WHERE notice.departure_id = $1 ORDER BY notice.requested_at DESC, notice.id DESC`,
      [id],
    );

    return {
      items: rows.map(({ actorUserId, requestedAt, completedAt, ...item }) => ({
        ...item,
        actorUserId: actorUserId ?? undefined,
        requestedAt: requestedAt.toISOString(),
        completedAt: completedAt?.toISOString(),
      })),
    };
  }

  async getFailed(manager: EntityManager, departureId: string, id: string) {
    const [notice] = await manager.query<NoticeRecord[]>(
      `SELECT ${noticeColumns} FROM departure_notifications
       WHERE departure_id = $1 AND id = $2 AND status = 'failed'
         AND (delivery_expires_at IS NULL OR delivery_expires_at > statement_timestamp())
       FOR UPDATE`,
      [departureId, id],
    );

    return notice;
  }

  async retryCancellations(
    manager: EntityManager,
    id: string,
    actorUserId: string,
    processId: string,
  ) {
    const departure = await this.getDeparture(manager, id);

    if (departure?.operationStatus !== 'cancelled') {
      throw new ConflictException('DEPARTURE_NOTIFICATION_CANNOT_RETRY');
    }

    const occurredAt = this.clock.now();
    const notices = await manager.query<NoticeRecord[]>(
      `WITH changed AS (
  UPDATE departure_notifications notice SET attempts=0,status='pending',requested_at=$2,
          completed_at=NULL,available_at=statement_timestamp(),actor_user_id=$3,process_id=$4,
          delivery_expires_at=NULL,recipient=''
        WHERE notice.departure_id=$1 AND ${retryableCancellation}
        RETURNING notice.*) SELECT ${noticeColumns} FROM changed`,
      [id, occurredAt, actorUserId, processId],
    );

    for (const notice of notices) {
      await recordNotificationStatus(manager, notice, 'pending', occurredAt);
    }

    return notices.length;
  }

  async retryFailed(
    manager: EntityManager,
    notice: NoticeRecord,
    actorUserId: string,
    processId: string,
  ) {
    const occurredAt = this.clock.now();

    await manager.query(
      `UPDATE departure_notifications SET attempts = 0, status = 'pending', requested_at = $2,
         completed_at = NULL, available_at = statement_timestamp(), actor_user_id = $3, process_id = $4
       WHERE id = $1`,
      [notice.id, occurredAt, actorUserId, processId],
    );
    await recordNotificationStatus(
      manager,
      { ...notice, actorUserId, processId },
      'pending',
      occurredAt,
    );
  }

  async claim(now: Date, lease: OutboxLease) {
    const [entry] = await this.database.query<DepartureNotificationEntry[]>(
      `WITH next AS (
         SELECT id FROM departure_notifications WHERE status = 'pending' AND available_at <= $1
           AND (lease_expires_at IS NULL OR lease_expires_at <= $1)
         ORDER BY available_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
       ), claimed AS (
         UPDATE departure_notifications AS entry SET lease_token = $2, lease_expires_at = $3,
           delivery_expires_at = coalesce(entry.delivery_expires_at,
             CASE WHEN entry.kind = 'automatic_reminder' THEN $1::timestamptz + interval '24 hours' ELSE $4 END)
         FROM next WHERE entry.id = next.id RETURNING entry.*
       )
       SELECT ${noticeColumns}, attempts, lease_token AS "leaseToken", lease_expires_at AS "leaseExpiresAt"
       FROM claimed`,
      [
        now,
        lease.leaseToken,
        lease.leaseExpiresAt,
        new Date(now.getTime() + deliveryWindowMs),
      ],
    );

    return entry ?? null;
  }

  async current(id: string, leaseToken: string) {
    const rows = await this.database.query<DepartureNotificationEntry[]>(
      `SELECT ${noticeColumns},attempts,lease_token AS "leaseToken",lease_expires_at AS "leaseExpiresAt" FROM departure_notifications WHERE id=$1 AND lease_token=$2 AND status='pending'`,
      [id, leaseToken],
    );

    return rows.at(0);
  }

  finish(entry: DepartureNotificationEntry, status: TerminalNoticeStatus) {
    return this.database.transaction((manager) =>
      this.release(manager, entry, status, entry.attempts),
    );
  }

  deliver(
    entry: DepartureNotificationEntry,
    evaluate: (
      manager: EntityManager,
    ) => Promise<TerminalNoticeStatus | 'deferred' | 'ready'>,
  ) {
    return this.database.transaction(async (manager) => {
      await this.lockDeparture(manager, entry.departureId);

      const [leased] = await manager.query<{ id: string }[]>(
        `SELECT id FROM departure_notifications
         WHERE id = $1 AND status = 'pending' AND lease_token = $2
           AND lease_expires_at > statement_timestamp() FOR UPDATE`,
        [entry.id, entry.leaseToken],
      );

      if (!leased) {
        return;
      }

      const status = await evaluate(manager);

      if (status === 'ready') {
        await manager.query(
          'UPDATE departure_notifications SET recipient=$2 WHERE id=$1',
          [entry.id, entry.recipient],
        );

        return true;
      }

      if (status === 'deferred') {
        return this.release(
          manager,
          entry,
          null,
          entry.attempts,
          new Date(Date.now() + 1000),
        );
      }

      return this.release(manager, entry, status, entry.attempts);
    });
  }

  fail(
    entry: DepartureNotificationEntry,
    attempt: number,
    retryAt: Date | null,
  ) {
    return this.database.transaction((manager) =>
      this.release(manager, entry, retryAt ? null : 'failed', attempt, retryAt),
    );
  }

  private async release(
    manager: EntityManager,
    entry: DepartureNotificationEntry,
    status: TerminalNoticeStatus | null,
    attempt: number,
    retryAt: Date | null = null,
  ) {
    const occurredAt = this.clock.now();
    const [released] = await manager.query<{ id: string }[]>(
      `WITH changed AS (
         UPDATE departure_notifications SET status = coalesce($3, status),
           recipient=$7, available_at = coalesce($4, available_at), attempts = $5,
           completed_at = CASE WHEN $3 IS NULL THEN NULL ELSE $6::timestamptz END,
           lease_token = NULL, lease_expires_at = NULL
         WHERE id = $1 AND lease_token = $2 AND status = 'pending'
         RETURNING id
       ) SELECT id FROM changed`,
      [
        entry.id,
        entry.leaseToken,
        status,
        retryAt,
        attempt,
        occurredAt,
        entry.recipient,
      ],
    );

    if (released && status) {
      await recordNotificationStatus(manager, entry, status, occurredAt);
    }

    return !!released;
  }
}

export async function cancelObsoleteMeetingNotices(
  manager: EntityManager,
  departureId: string,
  revision: number | null,
  actorUserId: string,
  occurredAt: Date,
  processId: string,
) {
  const notices = await manager.query<NoticeRecord[]>(
    `WITH cancelled AS (
       UPDATE departure_notifications SET status = 'cancelled', completed_at = $3,
         lease_token = NULL, lease_expires_at = NULL
       WHERE departure_id = $1 AND kind <> 'departure_cancelled' AND ($2::int IS NULL OR (meeting_revision < $2 AND kind <> 'missing_passengers'))
         AND status = 'pending'
       RETURNING *
     ) SELECT ${noticeColumns} FROM cancelled`,
    [departureId, revision, occurredAt],
  );

  for (const notice of notices) {
    await recordNotificationStatus(
      manager,
      { ...notice, actorUserId, processId },
      'cancelled',
      occurredAt,
    );
  }
}

async function recordNotificationStatus(
  manager: EntityManager,
  notice: Pick<
    NoticeRecord,
    | 'id'
    | 'departureId'
    | 'departureCode'
    | 'bookingCode'
    | 'kind'
    | 'actorUserId'
    | 'processId'
  >,
  status: NoticeStatus,
  occurredAt: Date,
) {
  await appendDepartureOperationHistory(manager, {
    departureId: notice.departureId,
    occurredAt,
    actorUserId: notice.actorUserId ?? undefined,
    action: 'notification_' + status,
    details: {
      notificationId: notice.id,
      bookingCode: notice.bookingCode,
      kind: notice.kind,
    },
  });
  await recordBookingAudit(
    manager,
    notice.actorUserId
      ? staffBookingAudit(notice.actorUserId, occurredAt, notice.processId)
      : {
          actor: { type: 'system' },
          occurredAt,
          processId: notice.processId,
        },
    'departure.notification',
    { id: notice.departureId, code: notice.departureCode },
    [
      { name: 'notificationId', after: notice.id },
      { name: 'notificationKind', after: notice.kind },
      { name: 'notificationStatus', after: status },
    ],
  );
}
