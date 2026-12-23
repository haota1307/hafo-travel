export const vietnamToday =
  "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";

export const departureCode = `('KH-' || lpad(departure.code_number::text, greatest(3, length(departure.code_number::text)), '0'))`;

export const departureDateText = `to_char(departure.departure_date, 'YYYY-MM-DD')`;

export const eligiblePublicDeparture = `departure.deleted_at IS NULL
  AND departure.status = 'open' AND departure.departure_date >= ${vietnamToday}`;

export const tourLabels = `
  LEFT JOIN tour_locales AS localized ON localized.tour_id = tour.id AND localized.locale = $1
  LEFT JOIN tour_locales AS vi ON vi.tour_id = tour.id AND vi.locale = 'vi'`;

export const tourTitle = `COALESCE(NULLIF(localized.draft_page->>'title', ''), NULLIF(vi.draft_page->>'title', ''), tour.slug)`;
export const departureTourRows = `
  FROM departures AS departure JOIN tours AS tour ON tour.id = departure.tour_id
  ${tourLabels}
`;
