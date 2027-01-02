import { NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import type { DepartureOperationStatus } from '@common/constants/departure-operation.constants';
import type {
  Booking,
  BookingDeparture,
} from '@common/interfaces/grpc/booking/v1/booking';

import { departureSeats } from '@booking/common/departure-capacity.expression';
import { customerRequestProjection } from '@booking/reservation/repositories/booking-customer-request-query';

export const bookingCode = `'DT-' || lpad(booking.code_number::text, greatest(3, length(booking.code_number::text)), '0')`;
export const title = `COALESCE(NULLIF(localized.draft_page->>'title', ''), NULLIF(vi.draft_page->>'title', ''), tour.slug)`;
export const joins = `JOIN tours tour ON tour.id = departure.tour_id
  LEFT JOIN tour_locales localized ON localized.tour_id = tour.id AND localized.locale = $1
  LEFT JOIN tour_locales vi ON vi.tour_id = tour.id AND vi.locale = 'vi'`;

const bookingTotal = `(booking.data->>'totalVnd')::bigint`;

export const paymentStatus = `CASE
  WHEN balance.payment_amount > ${bookingTotal} THEN 'overpaid'
  WHEN ${bookingTotal} = 0 THEN 'not_required'
  WHEN balance.payment_amount = 0 THEN 'unpaid'
  WHEN balance.payment_amount = ${bookingTotal} THEN 'paid'
  ELSE 'partial' END`;

export const hasUnverifiedTransfer = `EXISTS (
  SELECT 1 FROM saga_runs
  WHERE state->>'name' = 'BookingPaymentSettlementSaga'
    AND state->>'status' IN ('reconciling', 'compensation_failed')
    AND state#>>'{input,event,referenceId}' = booking.id::text
)`;

export const remainingVnd = `CASE WHEN booking.status = 'cancelled' OR departure.operation_status='cancelled' THEN 0
  ELSE greatest(0, ${bookingTotal} - balance.retained) END`;

export const refundStatus = `CASE
  WHEN refunds.refunded = 0 THEN 'not_refunded'
  WHEN refunds.refunded = receipts.paid THEN 'fully_refunded'
  ELSE 'partially_refunded' END`;

export const bookingReceiptBalance = `CROSS JOIN LATERAL (
    SELECT coalesce(sum(collection.amount), 0) AS paid
    FROM booking_collections collection JOIN booking_receipts receipt ON receipt.collection_id = collection.id
    WHERE collection.booking_id = booking.id AND NOT receipt.voided
  ) receipts`;

export const bookingRefundBalance = `CROSS JOIN LATERAL (
    SELECT coalesce(sum(refund.amount), 0) AS refunded
    FROM booking_refunds refund WHERE refund.booking_id = booking.id AND NOT refund.voided
  ) refunds
  CROSS JOIN LATERAL (
    SELECT receipts.paid - refunds.refunded AS retained,
      CASE WHEN booking.status = 'cancelled' THEN receipts.paid
        ELSE receipts.paid - refunds.refunded END AS payment_amount
  ) balance`;

export const bookingSelect = `SELECT booking.data || jsonb_build_object(
  'id', booking.id, 'code', ${bookingCode},
  'departureId', booking.departure_id, 'departureCode', 'KH-' || lpad(departure.code_number::text, greatest(3, length(departure.code_number::text)), '0'),
  'departureOperationStatus', departure.operation_status, 'tourId', departure.tour_id, 'tourTitle', ${title}, 'departureDate', to_char(departure.departure_date, 'YYYY-MM-DD'),
  'adultCount', booking.adult_count, 'childCount', booking.child_count, 'infantCount', booking.infant_count,
  'paymentStatus', ${paymentStatus},
  'paidVnd', receipts.paid, 'refundedVnd', refunds.refunded, 'retainedVnd', balance.retained,
  'remainingVnd', ${remainingVnd},
  'refundableVnd', CASE
    WHEN booking.status = 'cancelled' THEN greatest(0, balance.retained)
    WHEN booking.status IN ('pending', 'confirmed') THEN greatest(0, balance.retained - ${bookingTotal})
    ELSE 0 END,
  'refundStatus', ${refundStatus},
  'status', booking.status, 'holdExpiresAt', to_char(booking.hold_expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'createdAt', to_char(booking.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'createdBy', booking.created_by
  ) || jsonb_strip_nulls(jsonb_build_object('customerRequest', ${customerRequestProjection}, 'meeting', departure.meeting_details))
  AS item, departure.operation_status AS "departureOperationStatus",
  (booking.departure_change_run_id IS NOT NULL OR EXISTS(SELECT 1 FROM payment_adjustment_outbox WHERE booking_id=booking.id AND status<>'synced')) AS "updatingFare"
  FROM bookings booking JOIN departures departure ON departure.id = booking.departure_id ${joins}
  ${bookingReceiptBalance}
  ${bookingRefundBalance}`;

export type DepartureRow = Omit<
  BookingDeparture,
  'priceVnd' | 'childPriceVnd' | 'infantPriceVnd'
> & {
  status: string;
  tourDeleted: boolean;
  priceVnd: string;
  childPriceVnd: string | null;
  infantPriceVnd: string | null;
};

export async function getBooking(
  manager: EntityManager,
  id: string,
  locale: string,
  customerUserId?: string,
) {
  const { item } = await getBookingWithDepartureOperation(
    manager,
    id,
    locale,
    customerUserId,
  );

  return item;
}

export async function getBookingWithDepartureOperation(
  manager: EntityManager,
  id: string,
  locale: string,
  customerUserId?: string,
) {
  const [row] = await manager.query<
    {
      item: Booking;
      departureOperationStatus: DepartureOperationStatus;
      updatingFare: boolean;
    }[]
  >(
    `${bookingSelect} WHERE booking.id = $2
      AND ($3::text IS NULL OR booking.data->>'customerUserId' = $3)`,
    [locale, id, customerUserId ?? null],
  );

  if (!row) {
    throw new NotFoundException('Booking not found');
  }

  return row;
}

export function departureSelect() {
  return `SELECT departure.id,
      'KH-' || lpad(departure.code_number::text, greatest(3, length(departure.code_number::text)), '0') AS code,
      tour.slug AS "tourSlug", departure.tour_id AS "tourId", ${title} AS "tourTitle", to_char(departure.departure_date, 'YYYY-MM-DD') AS "departureDate",
      departure.capacity, departure.price_vnd AS "priceVnd", departure.child_price_vnd AS "childPriceVnd", departure.infant_price_vnd AS "infantPriceVnd",
      jsonb_build_object('childMinAge', COALESCE(tour.child_min_age, 2), 'adultMinAge', COALESCE(tour.adult_min_age, 12)) AS "guestAgeRules",
      seats."heldSeats", seats."confirmedSeats", departure.capacity - seats."heldSeats" - seats."confirmedSeats" AS "remainingSeats",
      departure.status, tour.deleted_at IS NOT NULL AS "tourDeleted"
      FROM departures departure ${joins} CROSS JOIN LATERAL (${departureSeats}) seats`;
}

export function mapDeparture(row: DepartureRow): BookingDeparture {
  return {
    id: row.id,
    code: row.code,
    tourId: row.tourId,
    tourSlug: row.tourSlug,
    tourTitle: row.tourTitle,
    departureDate: row.departureDate,
    capacity: row.capacity,
    priceVnd: Number(row.priceVnd),
    childPriceVnd:
      row.childPriceVnd == null ? undefined : Number(row.childPriceVnd),
    infantPriceVnd:
      row.infantPriceVnd == null ? undefined : Number(row.infantPriceVnd),
    heldSeats: row.heldSeats,
    confirmedSeats: row.confirmedSeats,
    remainingSeats: row.remainingSeats,
    guestAgeRules: row.guestAgeRules,
  };
}
