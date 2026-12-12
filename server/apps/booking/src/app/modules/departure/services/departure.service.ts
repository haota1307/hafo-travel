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
  Departure,
  DepartureIdRequest,
  DepartureListQuery,
  PublicTourListQuery,
  WriteDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import { maxUnsignedInteger } from '@booking/catalog/catalog.constants';
import {
  requireBookingId,
  requireListRange,
  requireListSort,
  requireTourLocale,
} from '@booking/catalog/catalog.validation';
import { maxDepartureCapacity } from '@booking/departure/departure.constants';
import {
  DepartureRepository,
  type DepartureRow,
} from '@booking/departure/repositories/departure.repository';
import type { CreateScope } from '@booking/idempotency/create-idempotency';

function mapDeparture(value: DepartureRow): Departure {
  return {
    ...value,
    priceVnd: Number(value.priceVnd),
    childPriceVnd:
      value.childPriceVnd === null ? undefined : Number(value.childPriceVnd),
    infantPriceVnd:
      value.infantPriceVnd === null ? undefined : Number(value.infantPriceVnd),
  };
}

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

  const uniqueIds = [...new Set(ids.map(requireBookingId))];

  if (uniqueIds.length !== ids.length) {
    throw new BadRequestException('Duplicate departure IDs');
  }

  return uniqueIds;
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

  async create({
    actorUserId,
    idempotencyKey,
    ...request
  }: WriteDepartureRequest) {
    if (request.id !== undefined) {
      throw new BadRequestException('Creation does not accept a departure ID');
    }
    if (idempotencyKey !== undefined && !actorUserId?.trim()) {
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
      { ...request, status: request.status || 'closed' },
      scope,
    );
  }

  update(request: WriteDepartureRequest) {
    return this.write({ ...request, id: requireBookingId(request.id) });
  }

  async updateStatusMany({
    ids = [],
    status,
  }: BulkUpdateDepartureStatusRequest) {
    const departureStatus = DEPARTURE_STATUSES.find(
      (value) => value === status,
    );

    if (!departureStatus) {
      throw new BadRequestException('Invalid departure status update');
    }

    const updatedCount = await this.departures.updateStatusMany(
      requireDepartureIds(ids),
      departureStatus,
    );

    return { updatedCount };
  }

  async bulkDelete({ ids = [], actorUserId }: BulkDeleteDeparturesRequest) {
    if (!actorUserId?.trim() || actorUserId.length > 128) {
      throw new BadRequestException('Invalid actor ID');
    }

    const deleted = await this.departures.softDeleteMany(
      requireDepartureIds(ids),
      actorUserId,
    );

    return { deleted };
  }

  private async write(
    {
      id,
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
    createScope?: CreateScope,
  ) {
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
      createScope,
    );

    return mapDeparture(departure);
  }
}
