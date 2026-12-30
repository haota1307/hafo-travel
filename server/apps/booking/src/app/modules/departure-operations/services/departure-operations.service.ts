import type {
  AssignCancellationCasesRequest,
  CancellationCases,
  RecordCancellationContactRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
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

  updateCases(
    input: AssignCancellationCasesRequest | RecordCancellationContactRequest,
    processId?: string,
  ) {
    if (
      !input.actorUserId?.trim() ||
      ('cases' in input
        ? !input.cases.length
        : !input.note?.trim() ||
          input.note.length > 1000 ||
          (input.choice !== undefined &&
            ![
              'change_requested',
              'refund_requested',
              'awaiting_response',
            ].includes(input.choice)))
    ) {
      throw new BadRequestException('Invalid cancellation case');
    }

    return this.operations.updateCases(input, processId);
  }

  async cases(id?: string): Promise<CancellationCases> {
    const items = await this.operations.cases(
      id ? requireBookingId(id) : undefined,
    );
    const resolved = items.filter((item) => item.status === 'resolved').length;
    const awaitingRefund = items.filter(
      (item) => item.status === 'awaiting_refund',
    ).length;

    return {
      items,
      completed: resolved === items.length,
      total: items.length,
      resolved,
      awaitingRefund,
      pending: items.length - resolved - awaitingRefund,
      overdue: items.filter((item) => item.overdue).length,
    };
  }

  list({
    locale,
    page = 1,
    limit = 10,
    search = '',
    dateFrom,
    dateTo,
    sortOrder,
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

    if (
      sortOrder !== undefined &&
      sortOrder !== 'asc' &&
      sortOrder !== 'desc'
    ) {
      throw new BadRequestException('Invalid list sorting');
    }

    return this.operations.list({
      locale: requireTourLocale(locale),
      page,
      limit,
      search: search.trim(),
      operationStatus,
      dateFrom,
      dateTo,
      sortOrder,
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
    {
      id,
      locale,
      actorUserId,
      meeting,
      meetingPointId,
      reapplyMeetingPoint,
    }: UpdateDepartureMeetingRequest,
    processId?: string,
  ) {
    if (!actorUserId || actorUserId.length > 128) {
      throw new BadRequestException('Invalid staff actor');
    }

    return this.operations.updateMeeting(
      requireBookingId(id),
      requireTourLocale(locale),
      meeting,
      meetingPointId ? requireBookingId(meetingPointId) : undefined,
      reapplyMeetingPoint ?? false,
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
