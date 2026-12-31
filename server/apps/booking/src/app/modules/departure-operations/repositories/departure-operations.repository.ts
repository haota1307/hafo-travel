import { setNotificationProcessId } from '@common/notification-delivery/postgres';
import type { CancellationCase } from '@common/interfaces/grpc/booking/v1/booking';
import type {
  AssignCancellationCasesRequest,
  RecordCancellationContactRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  bookingCode,
  bookingReceiptBalance,
  bookingRefundBalance,
} from '@booking/reservation/repositories/booking-query';
import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type { DepartureAttendanceStatus } from '@common/constants/departure-operation.constants';
import type { TourLocale } from '@common/constants/tour.constants';
import type {
  DepartureMeeting,
  UpdateDepartureAttendanceRequest,
  DepartureOperation,
  DepartureOperationListQuery,
  DepartureOperationOverview,
  DepartureTourOption,
} from '@common/interfaces/grpc/booking/v1/booking';

import { currentMeetingPoint } from '@booking/catalog/repositories/meeting-point.repository';
import { BookingClock } from '@booking/common/booking-clock';
import {
  canStartGathering,
  canCancelDeparture,
} from '@booking/departure-operations/domain/departure-transition';
import { departureSeatsAt } from '@booking/common/departure-capacity.expression';
import {
  departureManifestCounts,
  readDepartureManifest,
} from '@booking/departure-operations/repositories/departure-manifest.repository';
import {
  expectedReturnDate,
  previouslyCompleted,
} from '@booking/departure-operations/repositories/departure-completion.repository';
import { updateDepartureAttendance } from './departure-attendance.repository';

import { startDepartureGathering } from '@booking/departure-operations/repositories/departure-gathering.repository';
import { updateDepartureMeeting } from '@booking/departure-operations/repositories/departure-meeting.repository';
import { listDepartureOperationHistory } from '@booking/departure-operations/repositories/departure-operation-history.repository';
import {
  departureCode,
  departureDateText,
  departureTourRows,
  tourLabels,
  tourTitle,
} from '@booking/departure/repositories/departure.expression';

function refundDeadline(confirmedAt: Date) {
  const local = new Date(confirmedAt.getTime() + 7 * 3600000);
  local.setUTCHours(16, 59, 59, 999);

  for (let remaining = 3; remaining > 0;) {
    local.setUTCDate(local.getUTCDate() + 1);

    if (local.getUTCDay() !== 0 && local.getUTCDay() !== 6) {
      remaining--;
    }
  }

  return local;
}

const missingPassengersCount = `(seats."confirmedSeats" - manifest."completePassengers")`;
const hasMissingPassengers = `${missingPassengersCount} > 0`;
const hasConfirmedPassengers = `seats."confirmedSeats" > 0`;
const hasMissingMeeting = 'departure.meeting_details IS NULL';
const hasNotDeparted =
  "departure.operation_status IN ('preparing','gathering')";
const vietnamDay = (now: string) =>
  `(${now}::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
const today = vietnamDay('$2');

const fields = `
  departure.id,
  ${departureCode} AS code,
  departure.tour_id AS "tourId",
  ${tourTitle} AS "tourTitle",
  ${departureDateText} AS "departureDate",
  to_char(${expectedReturnDate},'YYYY-MM-DD') AS "expectedReturnDate",
  ${previouslyCompleted} AS "previouslyCompleted",
  COALESCE(departure.operation_status='departed' AND ${today} > ${expectedReturnDate},false) AS "returnOverdue",
  departure.capacity,
  seats."confirmedSeats",
  manifest."completePassengers",
  attendance."presentPassengers",
  attendance."absentPassengers",
  (seats."confirmedSeats" - attendance."presentPassengers" - attendance."absentPassengers") AS "unmarkedPassengers",
  ${missingPassengersCount} AS "missingPassengers",
  departure.operation_status AS "operationStatus",
  EXISTS (
    SELECT 1 FROM departure_operation_history
    WHERE departure_id = departure.id AND action = 'departure_confirmed'
  ) AS "hasDeparted",
  departure.operation_revision AS "operationRevision",
  departure.operator_id AS "operatorId",
  departure.operator_name AS "operatorName",
  departure.meeting_details AS meeting,
  departure.meeting_revision AS "meetingRevision",
  to_char(${today}, 'YYYY-MM-DD') AS "today"`;

type OperationRow = Omit<
  DepartureOperation,
  'canCancel' | 'canStartGathering'
> & {
  hasDeparted: boolean;
  today: string;
};

function toDepartureOperation({
  hasDeparted,
  today,
  ...operation
}: OperationRow): DepartureOperation {
  return {
    ...operation,
    canCancel: canCancelDeparture(operation.operationStatus, hasDeparted),
    canStartGathering: canStartGathering(
      operation.operationStatus,
      operation.meeting?.date,
      today,
    ),
  };
}

const seatRowsAt = (now: string) =>
  `CROSS JOIN LATERAL (${departureSeatsAt(now)}) AS seats`;
const seatRows = seatRowsAt('$2::timestamptz');
const manifestRows = `CROSS JOIN LATERAL (${departureManifestCounts}) AS manifest`;
const departureDateFrom = (date: string) =>
  `departure.departure_date >= ${date}`;
const departureDateTo = (date: string) => `departure.departure_date <= ${date}`;

const attendanceRows = `CROSS JOIN LATERAL (
  SELECT count(*) FILTER (WHERE attendance.status = 'present')::integer AS "presentPassengers",
    count(*) FILTER (WHERE attendance.status = 'absent')::integer AS "absentPassengers"
  FROM departure_attendance attendance
  JOIN bookings booking ON booking.id = attendance.booking_id AND booking.departure_id = attendance.departure_id
  WHERE attendance.departure_id = departure.id AND attendance.invalidated_at IS NULL AND booking.status = 'confirmed'
) AS attendance`;

type ListOptions = Omit<
  DepartureOperationListQuery,
  'locale' | 'page' | 'limit' | 'search'
> & {
  locale: TourLocale;
  page: number;
  limit: number;
  search: string;
};

@Injectable()
export class DepartureOperationsRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
  ) {}

  updateCases(
    input: AssignCancellationCasesRequest | RecordCancellationContactRequest,
    processId?: string,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const event = {
        actorUserId: input.actorUserId,
        at: this.clock.now().toISOString(),
        ...('cases' in input
          ? { operatorName: input.operatorName }
          : {
              note: input.note.trim(),
              appointment: input.appointment,
              choice: input.choice,
            }),
      };
      const history = JSON.stringify([event]);
      await setNotificationProcessId(manager, processId);

      if ('cases' in input) {
        const [, count] = await manager.query<[unknown[], number]>(
          `WITH selected AS (
            SELECT c.departure_id,c.booking_id
            FROM departure_cancellation_bookings c
            JOIN jsonb_to_recordset($1::jsonb) AS item("bookingId" uuid,"departureId" uuid)
              ON c.departure_id=item."departureId" AND c.booking_id=item."bookingId"
            ORDER BY c.departure_id,c.booking_id FOR UPDATE OF c
          )
          UPDATE departure_cancellation_bookings c
          SET history=c.history||$2::jsonb,operator_id=$3,operator_name=$4
          FROM selected WHERE c.departure_id=selected.departure_id AND c.booking_id=selected.booking_id`,
          [
            JSON.stringify(input.cases),
            history,
            input.operatorId,
            input.operatorName,
          ],
        );

        if (count !== input.cases.length) {
          throw new ConflictException('Cancellation case unavailable');
        }

        return;
      }

      const [, count] = await manager.query<[unknown[], number]>(
        `UPDATE departure_cancellation_bookings SET history=history||$3::jsonb,
          progress=coalesce($4,CASE WHEN progress='awaiting_contact' THEN 'awaiting_response' ELSE progress END)
          WHERE departure_id=$1 AND booking_id=$2 AND progress<>'resolved'
            AND ($4::text IS NULL OR (progress<>'awaiting_refund' AND (request_id IS NULL OR progress=$4)))`,
        [input.departureId, input.bookingId, history, input.choice],
      );

      if (count !== 1) {
        throw new ConflictException('Cancellation case unavailable');
      }
    });
  }

  async cases(id?: string) {
    const now = this.clock.now();
    const rows = await this.dataSource.query<
      (CancellationCase & {
        occurredAt: Date;
        confirmedAt: Date | null;
        target: number;
      })[]
    >(
      `
 SELECT c.departure_id AS "departureId",c.booking_id AS "bookingId",${departureCode} AS "departureCode",
 ${bookingCode} AS "bookingCode",booking.data->>'name' AS name,booking.status AS "bookingStatus",
 NULLIF(btrim(booking.data->>'phoneNumber'),'') AS "contactPhone",
 NULLIF(btrim(booking.data->>'email'),'') AS "contactEmail",
 balance.retained::float8 AS "retainedVnd", c.operator_name AS "operatorName",
 EXISTS (SELECT 1 FROM booking_collections col JOIN booking_reconciliation rec ON rec.collection_id=col.id
 WHERE col.booking_id=c.booking_id AND col.cancelled_departure_id=c.departure_id
 AND NOT rec.resolved AND (rec.confirmed_payment_id IS NULL OR rec.confirmed_payment_id=rec.payment_id)
 AND NOT EXISTS(SELECT 1 FROM booking_receipts br WHERE br.collection_id=col.id AND br.transaction_id=rec.transaction_id)) AS "reconciliationRequired",
 c.progress AS status,c.occurred_at AS "occurredAt",c.history,
 c.refund_target_vnd AS target, c.refund_confirmed_at AS "confirmedAt",
 coalesce(n.status='failed',true) AS "directContact",
 coalesce(n.status='failed' AND NULLIF(btrim(n.recipient),'') IS NOT NULL,false) AS "cancellationEmailFailed"
 FROM departure_cancellation_bookings c JOIN departures departure ON departure.id=c.departure_id
 JOIN bookings booking ON booking.id=c.booking_id
 LEFT JOIN departure_notifications n ON n.departure_id=c.departure_id AND n.booking_id=c.booking_id AND n.kind='departure_cancelled'
 ${bookingReceiptBalance} ${bookingRefundBalance}
 WHERE ($1::uuid IS NULL OR c.departure_id=$1)
 ORDER BY c.occurred_at,c.booking_id`,
      [id],
    );

    return rows.map(({ occurredAt, confirmedAt, target, ...row }) => {
      const waiting = ['awaiting_contact', 'awaiting_response'].includes(
        row.status,
      );
      const elapsed = now.getTime() - occurredAt.getTime();

      const refundDue =
        row.status === 'awaiting_refund'
          ? refundDeadline(confirmedAt ?? occurredAt)
          : undefined;

      const changed = row.history.some(
        (event) => event.choice === 'departure_changed',
      );
      const outcome = changed
        ? target > 0
          ? 'changed_refunded'
          : 'changed'
        : target > 0
          ? 'fully_refunded'
          : 'cancelled_without_refund';

      return {
        ...row,
        status:
          row.status === 'resolved' && row.reconciliationRequired
            ? 'review'
            : row.status,
        outcome:
          row.status === 'resolved' && !row.reconciliationRequired
            ? outcome
            : undefined,
        dueAt: waiting
          ? new Date(occurredAt.getTime() + 48 * 3600000).toISOString()
          : refundDue?.toISOString(),
        overdue: refundDue
          ? now > refundDue
          : waiting && elapsed >= 48 * 3600000,
        escalation: waiting && elapsed >= 7 * 86400000,
      };
    });
  }

  list({
    locale,
    page,
    limit,
    search,
    tourId,
    dateFrom,
    dateTo,
    sortOrder,
    operationStatus,
    includePast,
    operatorId,
    missingPassengers,
    missingMeeting,
    excludeDeparted,
    hasConfirmedBookings,
  }: ListOptions) {
    const filter = `
      WHERE departure.deleted_at IS NULL
        AND ($3 = '' OR strpos(lower(${departureCode}), lower($3)) > 0
          OR strpos(lower(${tourTitle}), lower($3)) > 0)
        AND ($4::uuid IS NULL OR departure.tour_id = $4)
        AND ($5::date IS NULL OR ${departureDateFrom('$5')})
        AND ($6::date IS NULL OR ${departureDateTo('$6')})
        AND ($7 = '' OR departure.operation_status = $7)
        AND ($8::boolean OR ${departureDateFrom(today)})
        AND ($9::text IS NULL OR departure.operator_id = $9)
        AND (NOT $10::boolean OR ${hasMissingMeeting})
        ${excludeDeparted ? `AND ${hasNotDeparted}` : ''}
        ${hasConfirmedBookings ? `AND ${hasConfirmedPassengers}` : ''}
        ${missingPassengers ? `AND ${hasMissingPassengers}` : ''}`;
    const parameters = [
      locale,
      this.clock.now().toISOString(),
      search,
      tourId ?? null,
      dateFrom ?? null,
      dateTo ?? null,
      operationStatus ?? '',
      Boolean(includePast || dateFrom || dateTo),
      operatorId ?? null,
      Boolean(missingMeeting),
    ];
    const order =
      sortOrder === undefined
        ? `(departure.departure_date < ${today}),
           CASE WHEN departure.departure_date >= ${today} THEN departure.departure_date END,
           departure.departure_date DESC`
        : sortOrder === 'desc'
          ? 'departure.departure_date DESC'
          : 'departure.departure_date ASC';

    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const items = await manager.query<OperationRow[]>(
        `SELECT ${fields} ${departureTourRows} ${seatRows} ${manifestRows} ${attendanceRows} ${filter}
         ORDER BY ${order}, departure.code_number
         LIMIT $11 OFFSET $12`,
        [...parameters, limit, (page - 1) * limit],
      );
      const [{ total }] = await manager.query<{ total: string }[]>(
        `SELECT count(*) AS total ${departureTourRows}
         ${hasConfirmedBookings || missingPassengers ? seatRows : ''}
         ${missingPassengers ? manifestRows : ''} ${filter}`,
        parameters,
      );

      return { items: items.map(toDepartureOperation), total: Number(total) };
    });
  }

  async overview(): Promise<DepartureOperationOverview> {
    const [overview] = await this.dataSource.query<
      (Pick<DepartureOperationOverview, 'dateFrom' | 'dateTo'> & {
        missingMeetingDepartures: string;
        missingPassengers: string;
      })[]
    >(
      `WITH dates AS (SELECT ${vietnamDay('$1')} AS first_day)
       SELECT to_char(dates.first_day, 'YYYY-MM-DD') AS "dateFrom",
         to_char(dates.first_day + 6, 'YYYY-MM-DD') AS "dateTo", alerts.*
       FROM dates
       CROSS JOIN LATERAL (
         SELECT count(*) FILTER (WHERE ${hasConfirmedPassengers} AND ${hasMissingMeeting})
           AS "missingMeetingDepartures",
           coalesce(sum(${missingPassengersCount}) FILTER (WHERE ${hasMissingPassengers}), 0)
           AS "missingPassengers"
         FROM departures AS departure
         ${seatRowsAt('$1::timestamptz')}
         ${manifestRows}
         WHERE departure.deleted_at IS NULL AND ${hasNotDeparted}
           AND ${departureDateFrom('dates.first_day')}
           AND ${departureDateTo('dates.first_day + 6')}
       ) AS alerts`,
      [this.clock.now().toISOString()],
    );

    return {
      ...overview,
      missingMeetingDepartures: Number(overview.missingMeetingDepartures),
      missingPassengers: Number(overview.missingPassengers),
    };
  }

  async get(
    id: string,
    locale: TourLocale,
    manager: EntityManager = this.dataSource.manager,
  ) {
    const [departure] = await manager.query<OperationRow[]>(
      `SELECT ${fields}, departure.meeting_point_source AS "meetingPointSource",
        ${currentMeetingPoint} AS "meetingPointCurrent"
       ${departureTourRows}
       ${seatRows}
       ${manifestRows}
       ${attendanceRows}
       WHERE departure.id = $3 AND departure.deleted_at IS NULL`,
      [locale, this.clock.now().toISOString(), id],
    );

    return departure ? toDepartureOperation(departure) : undefined;
  }

  manifest(departureId: string, locale?: TourLocale) {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const operation = locale
        ? await this.get(departureId, locale, manager)
        : undefined;
      const exists = locale
        ? operation !== undefined
        : (
            await manager.query<{ id: string }[]>(
              `SELECT id FROM departures WHERE id = $1 AND deleted_at IS NULL`,
              [departureId],
            )
          ).length > 0;

      if (!exists) {
        return undefined;
      }

      const groups = await readDepartureManifest(
        manager,
        departureId,
        this.clock.now(),
      );

      return { groups, operation };
    });
  }

  updateMeeting(
    id: string,
    locale: TourLocale,
    meeting: DepartureMeeting | undefined,
    meetingPointId: string | undefined,
    reapplyMeetingPoint: boolean,
    actorUserId: string,
    processId?: string,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const meetingScheduleChanged = await updateDepartureMeeting(
        manager,
        id,
        meeting,
        meetingPointId,
        reapplyMeetingPoint,
        actorUserId,
        this.clock,
        processId,
      );

      const operation = await this.get(id, locale, manager);

      return { ...operation, meetingScheduleChanged };
    });
  }

  updateAttendance(
    request: Omit<UpdateDepartureAttendanceRequest, 'status'> & {
      status: DepartureAttendanceStatus;
    },
    processId?: string,
  ) {
    return this.dataSource.transaction((manager) =>
      updateDepartureAttendance(manager, request, this.clock, processId),
    );
  }

  startGathering(id: string, actorUserId: string, processId?: string) {
    return this.dataSource.transaction((manager) =>
      startDepartureGathering(manager, id, actorUserId, this.clock, processId),
    );
  }

  listTours(locale: TourLocale) {
    return this.dataSource.query<DepartureTourOption[]>(
      `SELECT tour.id, ${tourTitle} AS title
       FROM tours AS tour ${tourLabels}
       WHERE EXISTS (
         SELECT 1 FROM departures AS departure
         WHERE departure.tour_id = tour.id AND departure.deleted_at IS NULL
       )
       ORDER BY title, tour.id`,
      [locale],
    );
  }

  history(departureId: string) {
    return listDepartureOperationHistory(this.dataSource.manager, departureId);
  }
}
