import { BadRequestException } from '@nestjs/common';

import type {
  DepartureMeeting,
  MeetingPoint,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  isDateOnlyWithNonzeroYear,
  TIME_HH_MM_PATTERN,
} from '@common/utils/date.util';

import {
  isGoogleMapsUrl,
  isMeetingDateForDeparture,
} from '@booking/common/meeting-point.validation';

function isMeetingContactPhone(value: string) {
  return (
    value.length <= 40 && /^\+?[\d .()-]+$/.test(value) && /\d/.test(value)
  );
}

export function hasMeetingScheduleChanged(
  previous: DepartureMeeting | null,
  next: DepartureMeeting,
) {
  if (
    !previous?.date ||
    !previous.time ||
    !previous.locationName ||
    !previous.address
  ) {
    return false;
  }

  return (
    previous.date !== next.date ||
    previous.time !== next.time ||
    previous.locationName !== next.locationName ||
    previous.locationNameEn !== next.locationNameEn ||
    previous.address !== next.address
  );
}

export function requireDepartureMeeting(
  meeting: DepartureMeeting | undefined,
  source: MeetingPoint | null,
  departureDate: string,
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
    !isDateOnlyWithNonzeroYear(date) ||
    !time ||
    !TIME_HH_MM_PATTERN.test(time)
  ) {
    throw new BadRequestException('INVALID_DEPARTURE_MEETING');
  }

  if (
    !locationName ||
    locationName.length > 160 ||
    (locationNameEn && locationNameEn.length > 160) ||
    (directionsVi && directionsVi.length > 1000) ||
    (directionsEn && directionsEn.length > 1000) ||
    !address ||
    address.length > 300 ||
    (contactPhone && !isMeetingContactPhone(contactPhone)) ||
    (notes && notes.length > 1000) ||
    textFields.some((value) => value?.includes('\0'))
  ) {
    throw new BadRequestException('INVALID_DEPARTURE_MEETING');
  }

  if (mapsUrl && (mapsUrl.length > 1000 || !isGoogleMapsUrl(mapsUrl))) {
    throw new BadRequestException('INVALID_DEPARTURE_MEETING_MAPS_URL');
  }

  if (!isMeetingDateForDeparture(date, departureDate)) {
    throw new BadRequestException('INVALID_DEPARTURE_MEETING_DATE');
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
