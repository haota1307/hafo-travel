export function isBookingPaymentOverdue(
  {
    status,
    departureDate,
    remainingVnd,
  }: { status: string; departureDate: string; remainingVnd?: number },
  now: Date,
) {
  const deadline = Date.parse(`${departureDate}T00:00:00+07:00`) - 60_000;

  return (
    status === "confirmed" &&
    (remainingVnd ?? 0) > 0 &&
    now.getTime() >= deadline
  );
}
