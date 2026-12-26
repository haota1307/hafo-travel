export const departureOperationsPath = "/dashboard/departure-operations";

export const departureOperationSections = [
  { id: "passengers", label: "manifest.tab" },
  { id: "attendance", label: "attendance.tab" },
  { id: "notifications", label: "notifications.tab" },
  { id: "cases", label: "cases.title" },
  { id: "tasks", label: "tasks.title" },
  { id: "history", label: "history" },
] as const;

export type DepartureOperationMode =
  "view" | "edit" | (typeof departureOperationSections)[number]["id"];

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
