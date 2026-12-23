import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isDateString } from 'class-validator';

import {
  DEPARTURE_ATTENDANCE_STATUSES,
  DEPARTURE_OPERATION_STATUSES,
} from '@common/constants/departure-operation.constants';
import type {
  DepartureIdRequest,
  DepartureManifestRequest,
  DepartureOperationActorRequest,
  DepartureOperationListQuery,
  PublicTourListQuery,
  UpdateDepartureMeetingRequest,
  UpdateDepartureAttendanceRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  requireBookingId,
  requireListRange,
  requireTourLocale,
} from '@booking/common/booking.validation';
import { requireDepartureMeeting } from '@booking/departure-operations/domain/departure-meeting';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';

function validDate(value: string | undefined) {
  return (
    value === undefined ||
    (/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value) &&
      isDateString(value, { strict: true }))
  );
}

@Injectable()
export class DepartureOperationsService {
  constructor(private readonly operations: DepartureOperationsRepository) {}

  list({
    locale,
    page = 1,
    limit = 10,
    search = '',
    dateFrom,
    dateTo,
    operationStatus,
    tourId,
    includePast,
    operatorId,
    missingPassengers,
    missingMeeting,
    excludeDeparted,
    hasConfirmedBookings,
  }: DepartureOperationListQuery) {
    requireListRange(page, limit, search);

    if (
      !validDate(dateFrom) ||
      !validDate(dateTo) ||
      (dateFrom && dateTo && dateFrom > dateTo)
    ) {
      throw new BadRequestException('Invalid departure date range');
    }

    if (
      operationStatus !== undefined &&
      !DEPARTURE_OPERATION_STATUSES.some((status) => status === operationStatus)
    ) {
      throw new BadRequestException('Invalid departure operation status');
    }

    return this.operations.list({
      locale: requireTourLocale(locale),
      page,
      limit,
      search: search.trim(),
      operationStatus,
      dateFrom,
      dateTo,
      tourId: tourId === undefined ? undefined : requireBookingId(tourId),
      includePast,
      operatorId,
      missingPassengers,
      missingMeeting,
      excludeDeparted,
      hasConfirmedBookings,
    });
  }

  overview() {
    return this.operations.overview();
  }

  async get({ id, locale }: DepartureIdRequest) {
    const departure = await this.operations.get(
      requireBookingId(id),
      requireTourLocale(locale),
    );

    if (!departure) {
      throw new NotFoundException('Departure not found');
    }

    return departure;
  }

  async manifest({ id, locale, includeOperation }: DepartureManifestRequest) {
    const language = requireTourLocale(locale);
    const manifest = await this.operations.manifest(
      requireBookingId(id),
      includeOperation ? language : undefined,
    );

    if (!manifest) {
      throw new NotFoundException('Departure not found');
    }

    return manifest;
  }

  updateMeeting(
    { id, locale, actorUserId, meeting }: UpdateDepartureMeetingRequest,
    processId?: string,
  ) {
    if (!actorUserId || actorUserId.length > 128) {
      throw new BadRequestException('Invalid staff actor');
    }

    return this.operations.updateMeeting(
      requireBookingId(id),
      requireTourLocale(locale),
      requireDepartureMeeting(meeting),
      actorUserId,
      processId,
    );
  }

  updateAttendance(
    request: UpdateDepartureAttendanceRequest,
    processId?: string,
  ) {
    const { id, bookingId, rowKey, actorUserId } = request;
    const status = DEPARTURE_ATTENDANCE_STATUSES.find(
      (value) => value === request.status,
    );

    if (
      !actorUserId?.trim() ||
      actorUserId.length > 128 ||
      !status ||
      (rowKey !== undefined && (!rowKey || rowKey.length > 64))
    ) {
      throw new BadRequestException('Invalid departure attendance');
    }

    return this.operations.updateAttendance(
      {
        id: requireBookingId(id),
        bookingId: requireBookingId(bookingId),
        rowKey,
        actorUserId,
        status,
      },
      processId,
    );
  }

  startGathering(
    { id, actorUserId }: DepartureOperationActorRequest,
    processId?: string,
  ) {
    if (!actorUserId?.trim() || actorUserId.length > 128) {
      throw new BadRequestException('Invalid staff actor');
    }

    return this.operations.startGathering(
      requireBookingId(id),
      actorUserId,
      processId,
    );
  }

  async history(request: DepartureIdRequest) {
    const departure = await this.get(request);
    const items = await this.operations.history(departure.id);

    return { items };
  }

  async listTours({ locale }: PublicTourListQuery) {
    const items = await this.operations.listTours(requireTourLocale(locale));

    return { items };
  }
}
