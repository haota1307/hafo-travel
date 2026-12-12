export function dueOutboxFilter(now: Date) {
  return {
    nextAttemptAt: { $lte: now },
    $or: [{ leaseExpiresAt: null }, { leaseExpiresAt: { $lte: now } }],
  };
}

export function ownedOutboxFilter(
  { leaseToken }: { leaseToken: string },
  now: Date,
) {
  return {
    leaseToken,
    leaseExpiresAt: { $gt: now },
  };
}
