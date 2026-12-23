export const departureOperationsPath = "/dashboard/departure-operations";

export function departureOperationPath(id: string) {
  return `${departureOperationsPath}?record=${encodeURIComponent(id)}`;
}

export function departureOperationAlertPath(
  dateFrom: string,
  dateTo: string,
  alert: "missingMeeting" | "missingPassengers",
) {
  const query = new URLSearchParams({
    dateFrom,
    dateTo,
    excludeDeparted: "true",
    [alert]: "true",
  });

  if (alert === "missingMeeting") {
    query.set("hasConfirmedBookings", "true");
  }

  return `${departureOperationsPath}?${query}`;
}
