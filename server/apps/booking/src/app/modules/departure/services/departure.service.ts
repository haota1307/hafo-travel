import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isDateString } from 'class-validator';

import {
  DEPARTURE_BULK_LIMIT,
  DEPARTURE_SORT_FIELDS,
  DEPARTURE_STATUSES,
} from '@common/constants/departure.constants';
import type {
  BulkDeleteDeparturesRequest,
  BulkUpdateDepartureStatusRequest,
  DepartureIdRequest,
  DepartureListQuery,
  PublicTourListQuery,
  WriteDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import { requireTourLocale } from '@booking/catalog/catalog.validation';
import { maxUnsignedInteger } from '@booking/common/booking.constants';
import {
  requireBookingId,
  requireDistinctBookingIds,
  requireListRange,
  requireListSort,
} from '@booking/common/booking.validation';
import { maxDepartureCapacity } from '@booking/departure/departure.constants';
import { mapDeparture } from '@booking/departure/mappers/departure.mapper';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import type { CreateScope } from '@booking/idempotency/create-idempotency';

function requireFareChange(value: number | undefined, clear = false) {
  if (
    value !== undefined &&
    (clear ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > maxUnsignedInteger)
  ) {
    throw new BadRequestException('Invalid departure fare');
  }

  return clear ? null : value;
}

function requireDepartureIds(ids: string[]) {
  if (!ids.length || ids.length > DEPARTURE_BULK_LIMIT) {
    throw new BadRequestException('Invalid number of departure IDs');
  }

  return requireDistinctBookingIds(ids, 'Duplicate departure IDs');
}

@Injectable()
export class DepartureService {
  constructor(private readonly departures: DepartureRepository) {}

  async list({
    locale,
    page = 1,
    limit = 10,
    search = '',
    status,
    upcoming = false,
    sortBy,
    sortOrder,
  }: DepartureListQuery) {
    requireListRange(page, limit, search);

    const filterStatus = DEPARTURE_STATUSES.find((value) => value === status);
    const sort = requireListSort(DEPARTURE_SORT_FIELDS, sortBy, sortOrder);

    if (status !== undefined && !filterStatus) {
      throw new BadRequestException('Invalid departure status');
    }

    const { items, total } = await this.departures.list({
      locale: requireTourLocale(locale),
      page,
      limit,
      search: search.trim(),
      status: filterStatus,
      upcoming,
      ...sort,
    });

    return { items: items.map(mapDeparture), total };
  }

  async listTours({ locale }: PublicTourListQuery) {
    const items = await this.departures.listTours(requireTourLocale(locale));

    return { items };
  }

  async get({ id, locale }: DepartureIdRequest) {
    const departure = await this.departures.get(
      requireBookingId(id),
      requireTourLocale(locale),
    );

    if (!departure) {
      throw new NotFoundException('Departure not found');
    }

    return mapDeparture(departure);
  }

  async create(
    { actorUserId, idempotencyKey, ...request }: WriteDepartureRequest,
    processId?: string,
  ) {
    if (request.id !== undefined) {
      throw new BadRequestException('Creation does not accept a departure ID');
    }
    if (!actorUserId?.trim()) {
      throw new BadRequestException('Missing create actor');
    }

    const scope =
      idempotencyKey === undefined
        ? undefined
        : {
            operation: 'departure.create',
            actorId: actorUserId,
            key: idempotencyKey,
          };

    return this.write(
      { ...request, actorUserId, status: request.status || 'closed' },
      processId,
      scope,
    );
  }

  update(request: WriteDepartureRequest, processId?: string) {
    return this.write(
      { ...request, id: requireBookingId(request.id) },
      processId,
    );
  }

  async updateStatusMany(
    { ids = [], status, actorUserId }: BulkUpdateDepartureStatusRequest,
    processId?: string,
  ) {
    const departureStatus = DEPARTURE_STATUSES.find(
      (value) => value === status,
    );

    if (!departureStatus || !actorUserId?.trim()) {
      throw new BadRequestException('Invalid departure status update');
    }

    const updatedCount = await this.departures.updateStatusMany(
      requireDepartureIds(ids),
      departureStatus,
      actorUserId,
      processId,
    );

    return { updatedCount };
  }

  async bulkDelete(
    { ids = [], actorUserId }: BulkDeleteDeparturesRequest,
    processId?: string,
  ) {
    if (!actorUserId?.trim() || actorUserId.length > 128) {
      throw new BadRequestException('Invalid actor ID');
    }

    const deleted = await this.departures.softDeleteMany(
      requireDepartureIds(ids),
      actorUserId,
      processId,
    );

    return { deleted };
  }

  private async write(
    {
      id,
      actorUserId,
      locale,
      tourId: value,
      departureDate,
      capacity,
      priceVnd,
      childPriceVnd,
      infantPriceVnd,
      clearChildPriceVnd,
      clearInfantPriceVnd,
      status,
    }: WriteDepartureRequest,
    processId?: string,
    createScope?: CreateScope,
  ) {
    if (!actorUserId?.trim()) {
      throw new BadRequestException('Invalid actor ID');
    }

    const tourId = requireBookingId(value);
    const departureStatus = DEPARTURE_STATUSES.find(
      (value) => value === status,
    );

    if (
      !departureStatus ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > maxDepartureCapacity ||
      !Number.isInteger(priceVnd) ||
      priceVnd < 0 ||
      priceVnd > maxUnsignedInteger ||
      !/^\d{4}-\d{2}-\d{2}$/.test(departureDate) ||
      departureDate.startsWith('0000') ||
      !isDateString(departureDate, { strict: true })
    ) {
      throw new BadRequestException('Invalid departure details');
    }

    const departure = await this.departures.write(
      id,
      requireTourLocale(locale),
      {
        tourId,
        departureDate,
        capacity,
        priceVnd,
        childPriceVnd: requireFareChange(childPriceVnd, clearChildPriceVnd),
        infantPriceVnd: requireFareChange(infantPriceVnd, clearInfantPriceVnd),
        status: departureStatus,
      },
      actorUserId,
      processId,
      createScope,
    );

    return mapDeparture(departure);
  }
}
