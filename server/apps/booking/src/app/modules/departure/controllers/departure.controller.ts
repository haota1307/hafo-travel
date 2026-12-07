import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  DEPARTURE_SERVICE_METHODS,
  DEPARTURE_SERVICE_NAME,
  type BulkDeleteDeparturesRequest,
  type BulkUpdateDepartureStatusRequest,
  type DepartureIdRequest,
  type DepartureListQuery,
  type PublicTourListQuery,
  type WriteDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import { DepartureService } from '@booking/departure/services/departure.service';

@Controller()
export class DepartureController {
  constructor(private readonly departures: DepartureService) {}

  @GrpcMethod(DEPARTURE_SERVICE_NAME, DEPARTURE_SERVICE_METHODS.LIST_DEPARTURES)
  listDepartures(request: DepartureListQuery) {
    return this.departures.list(request);
  }

  @GrpcMethod(
    DEPARTURE_SERVICE_NAME,
    DEPARTURE_SERVICE_METHODS.LIST_DEPARTURE_TOURS,
  )
  listDepartureTours(request: PublicTourListQuery) {
    return this.departures.listTours(request);
  }

  @GrpcMethod(DEPARTURE_SERVICE_NAME, DEPARTURE_SERVICE_METHODS.GET_DEPARTURE)
  getDeparture(request: DepartureIdRequest) {
    return this.departures.get(request);
  }

  @GrpcMethod(
    DEPARTURE_SERVICE_NAME,
    DEPARTURE_SERVICE_METHODS.CREATE_DEPARTURE,
  )
  createDeparture(request: WriteDepartureRequest) {
    return this.departures.create(request);
  }

  @GrpcMethod(
    DEPARTURE_SERVICE_NAME,
    DEPARTURE_SERVICE_METHODS.UPDATE_DEPARTURE,
  )
  updateDeparture(request: WriteDepartureRequest) {
    return this.departures.update(request);
  }

  @GrpcMethod(
    DEPARTURE_SERVICE_NAME,
    DEPARTURE_SERVICE_METHODS.BULK_UPDATE_DEPARTURE_STATUS,
  )
  bulkUpdateDepartureStatus(request: BulkUpdateDepartureStatusRequest) {
    return this.departures.updateStatusMany(request);
  }

  @GrpcMethod(
    DEPARTURE_SERVICE_NAME,
    DEPARTURE_SERVICE_METHODS.BULK_DELETE_DEPARTURES,
  )
  bulkDeleteDepartures(request: BulkDeleteDeparturesRequest) {
    return this.departures.bulkDelete(request);
  }
}
