const guests = 'adult_count::bigint + child_count + infant_count';
const held = "status = 'pending' AND hold_expires_at > $2::timestamptz";
const confirmed = "status = 'confirmed'";

export const departureSeats = `SELECT
  COALESCE(sum(${guests}) FILTER (WHERE ${held}), 0)::integer AS "heldSeats",
  COALESCE(sum(${guests}) FILTER (WHERE ${confirmed}), 0)::integer AS "confirmedSeats"
  FROM bookings WHERE departure_id = departure.id`;

export const occupiedSeatsQuery = `SELECT COALESCE(sum(${guests}), 0) AS occupied FROM bookings
  WHERE departure_id = $1 AND (${confirmed} OR (${held}))`;
