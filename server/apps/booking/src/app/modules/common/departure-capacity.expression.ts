const guests = 'adult_count::bigint + child_count + infant_count';
const heldAt = (now: string) =>
  `status = 'pending' AND hold_expires_at > ${now}`;
const confirmed = "status = 'confirmed'";

export const occupiesSeatsAt = (now: string) =>
  `(${confirmed} OR (${heldAt(now)}))`;

export const departureSeatsAt = (now: string) => `SELECT
  COALESCE(sum(${guests}) FILTER (WHERE ${heldAt(now)}), 0)::integer AS "heldSeats",
  COALESCE(sum(${guests}) FILTER (WHERE ${confirmed}), 0)::integer AS "confirmedSeats"
  FROM bookings
  WHERE departure_id = departure.id`;

export const departureSeats = departureSeatsAt('$2::timestamptz');

export const occupiedSeatsQuery = `SELECT COALESCE(sum(${guests}), 0) AS occupied
  FROM bookings
  WHERE departure_id = $1
    AND ${occupiesSeatsAt('$2::timestamptz')}`;
