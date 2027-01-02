import type { Departure } from "./departures.schema";

export function canChangeSalesStatus(departure: Departure) {
  const { tourDeleted, operationStatus } = departure;

  return (
    !tourDeleted &&
    operationStatus !== "completed" &&
    operationStatus !== "departed" &&
    operationStatus !== "cancelled"
  );
}
