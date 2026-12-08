export const maxDepartureCapacity = 2_147_483_647;

export const vietnamToday =
  "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";

export const departureCode = `('KH-' || lpad(departure.code_number::text, greatest(3, length(departure.code_number::text)), '0'))`;

export const departureDateText = `to_char(departure.departure_date, 'YYYY-MM-DD')`;

export const eligiblePublicDeparture = `departure.deleted_at IS NULL
  AND departure.status = 'open' AND departure.departure_date >= ${vietnamToday}`;
