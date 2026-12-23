import type { EntityManager } from 'typeorm';

import type {
  Booking,
  BookingPassenger,
  DepartureManifestGroup,
  DepartureManifestRow,
} from '@common/interfaces/grpc/booking/v1/booking';

import { bookingDate } from '@booking/reservation/domain/booking-policy';
import { customerRequestExpiresOn } from '@booking/reservation/repositories/booking-customer-request-query';
import {
  bookingCode,
  bookingReceiptBalance,
  bookingRefundBalance,
  remainingVnd,
} from '@booking/reservation/repositories/booking-query';

const ageGroups = ['adult', 'child', 'infant'] as const;

const namedPassengers = `
  SELECT passenger, position
  FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(booking.data->'passengers') = 'array'
      THEN booking.data->'passengers' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS passengers(passenger, position)
  WHERE nullif(btrim(passenger->>'name'), '') IS NOT NULL
`;

export const departureManifestBookingCounts = `SELECT (${ageGroups
  .map((group) => `least(booking.${group}_count, counts.${group})`)
  .join(' + ')})::integer AS "completePassengers"
  FROM (
    SELECT ${ageGroups
      .map(
        (group) =>
          `count(*) FILTER (WHERE passenger->>'ageGroup' = '${group}') AS ${group}`,
      )
      .join(', ')}
    FROM (${namedPassengers}) AS named
  ) AS counts`;

export const departureManifestCounts = `SELECT
    coalesce(sum(counts."completePassengers"), 0)::integer AS "completePassengers"
  FROM bookings booking
  CROSS JOIN LATERAL (${departureManifestBookingCounts}) AS counts
  WHERE booking.departure_id = departure.id AND booking.status = 'confirmed'`;

type ManifestBooking = Pick<
  DepartureManifestGroup,
  'bookingId' | 'bookingCode' | 'contactName'
> & {
  contactEmail: string | null;
  contactPhone: string | null;
  pendingRequest: DepartureManifestGroup['pendingRequest'] | null;
  remainingVnd: string;
  adultCount: number;
  childCount: number;
  infantCount: number;
  passengers: BookingPassenger[];
  attendance: Record<string, string>;
  guestAgeRules: DepartureManifestGroup['guestAgeRules'] | null;
};

export async function readDepartureManifest(
  manager: EntityManager,
  departureId: string,
  now: Date,
  bookingId?: string,
): Promise<DepartureManifestGroup[]> {
  const bookings = await manager.query<ManifestBooking[]>(
    `SELECT booking.id AS "bookingId", ${bookingCode} AS "bookingCode",
       booking.data->>'name' AS "contactName",
       nullif(booking.data->>'email', '') AS "contactEmail",
       nullif(booking.data->>'phoneNumber', '') AS "contactPhone",
       booking.adult_count AS "adultCount", booking.child_count AS "childCount",
       booking.infant_count AS "infantCount",
       booking.data->'guestAgeRules' AS "guestAgeRules",
       ${remainingVnd} AS "remainingVnd",
       (
         SELECT jsonb_build_object('id', request.id, 'type', request.type)
         FROM booking_customer_requests AS request
         LEFT JOIN departures AS proposed ON proposed.id = request.proposed_departure_id
         WHERE request.booking_id = booking.id AND request.status = 'pending'
           AND ${customerRequestExpiresOn} > $2::date
       ) AS "pendingRequest",
       coalesce((
         SELECT jsonb_agg(passenger ORDER BY position)
         FROM (${namedPassengers}) AS named
       ), '[]'::jsonb) AS passengers,
       coalesce((
         SELECT jsonb_object_agg(row_key, status)
         FROM departure_attendance
         WHERE departure_id = booking.departure_id AND booking_id = booking.id
           AND invalidated_at IS NULL
       ), '{}'::jsonb) AS attendance
       FROM bookings booking
       JOIN departures departure ON departure.id = booking.departure_id
       ${bookingReceiptBalance}
       ${bookingRefundBalance}
       WHERE booking.departure_id = $1 AND booking.status = 'confirmed'
         AND ($3::uuid IS NULL OR booking.id = $3)
       ORDER BY booking.code_number, booking.id`,
    [departureId, bookingDate(now), bookingId ?? null],
  );

  return bookings.map((booking) => ({
    bookingId: booking.bookingId,
    bookingCode: booking.bookingCode,
    contactName: booking.contactName,
    contactEmail: booking.contactEmail ?? undefined,
    contactPhone: booking.contactPhone ?? undefined,
    remainingVnd: Number(booking.remainingVnd),
    pendingRequest: booking.pendingRequest ?? undefined,
    guestAgeRules: booking.guestAgeRules ?? undefined,
    rows: buildDepartureManifestRows(
      { id: booking.bookingId, ...booking },
      booking.attendance,
    ),
  }));
}

export function buildDepartureManifestRows(
  booking: Pick<
    Booking,
    'id' | 'adultCount' | 'childCount' | 'infantCount' | 'passengers'
  >,
  attendance: Record<string, string> = {},
): DepartureManifestRow[] {
  return ageGroups.flatMap((ageGroup) => {
    const capacity = booking[`${ageGroup}Count`];
    const named = booking.passengers
      .filter(
        (passenger): passenger is BookingPassenger & { id: string } =>
          passenger.ageGroup === ageGroup &&
          !!passenger.id &&
          !!passenger.name.trim(),
      )
      .slice(0, capacity);
    const rows = named.map<DepartureManifestRow>(
      ({ id, name, dateOfBirth, gender, phoneNumber, note }) => ({
        key: id,
        passengerId: id,
        attendanceStatus: attendance[id] ?? 'unmarked',
        ageGroup,
        name,
        dateOfBirth,
        gender,
        phoneNumber,
        note,
      }),
    );

    for (let ordinal = 1; ordinal <= capacity - named.length; ordinal += 1) {
      const slotKey = `${booking.id}:${ageGroup}:${ordinal}`;

      rows.push({
        key: slotKey,
        slotKey,
        ageGroup,
        attendanceStatus: attendance[slotKey] ?? 'unmarked',
      });
    }

    return rows;
  });
}
