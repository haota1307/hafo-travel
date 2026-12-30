import { BadRequestException } from '@nestjs/common';
import { isDateString } from 'class-validator';

import type {
  DepartureMeeting,
  MeetingPoint,
} from '@common/interfaces/grpc/booking/v1/booking';

const meetingTime = /^([01]\d|2[0-3]):[0-5]\d$/;
const meetingDate = /^(?!0000)\d{4}-\d{2}-\d{2}$/;

export function isMeetingDateForDeparture(date: string, departureDate: string) {
  const departureDay = Date.parse(departureDate);
  const meetingDay = Date.parse(date);

  return (
    meetingDay === departureDay || meetingDay === departureDay - 86_400_000
  );
}

export function isGoogleMapsUrl(value: string) {
  const url = URL.parse(value);

  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port
  ) {
    return false;
  }

  if (['maps.app.goo.gl', 'maps.google.com'].includes(url.hostname)) {
    return true;
  }

  return (
    [
      'google.com',
      'www.google.com',
      'google.com.vn',
      'www.google.com.vn',
      'goo.gl',
    ].includes(url.hostname) &&
    (url.pathname === '/maps' || url.pathname.startsWith('/maps/'))
  );
}

export function requireDepartureMeeting(
  meeting: DepartureMeeting | undefined,
  source: MeetingPoint | null,
): DepartureMeeting {
  const date = meeting?.date;
  const time = meeting?.time;
  const locationName = (meeting?.locationName || source?.nameVi)?.trim();
  const locationNameEn = (meeting?.locationNameEn ?? source?.nameEn)?.trim();
  const directionsVi = (meeting?.directionsVi ?? source?.directionsVi)?.trim();
  const directionsEn = (meeting?.directionsEn ?? source?.directionsEn)?.trim();
  const address = (meeting?.address || source?.address)?.trim();
  const mapsUrl = (meeting?.mapsUrl ?? source?.mapsUrl)?.trim() || undefined;
  const contactPhone = meeting?.contactPhone?.trim() || undefined;
  const notes = meeting?.notes?.trim() || undefined;
  const textFields = [
    locationName,
    locationNameEn,
    directionsVi,
    directionsEn,
    address,
    mapsUrl,
    contactPhone,
    notes,
  ];

  if (
    !date ||
    !meetingDate.test(date) ||
    !isDateString(date, { strict: true }) ||
    !time ||
    !meetingTime.test(time) ||
    !locationName ||
    locationName.length > 160 ||
    (locationNameEn && locationNameEn.length > 160) ||
    (directionsVi && directionsVi.length > 1000) ||
    (directionsEn && directionsEn.length > 1000) ||
    !address ||
    address.length > 300 ||
    (contactPhone &&
      (contactPhone.length > 40 ||
        !/^\+?[\d .()-]+$/.test(contactPhone) ||
        !/\d/.test(contactPhone))) ||
    (notes && notes.length > 1000) ||
    textFields.some((value) => value?.includes('\0'))
  ) {
    throw new BadRequestException('INVALID_DEPARTURE_MEETING');
  }

  if (mapsUrl && (mapsUrl.length > 1000 || !isGoogleMapsUrl(mapsUrl))) {
    throw new BadRequestException('INVALID_DEPARTURE_MEETING_MAPS_URL');
  }

  return {
    date,
    time,
    locationName,
    ...(locationNameEn && { locationNameEn }),
    ...(directionsVi && { directionsVi }),
    ...(directionsEn && { directionsEn }),
    address,
    ...(mapsUrl && { mapsUrl }),
    ...(contactPhone && { contactPhone }),
    ...(notes && { notes }),
  };
}
