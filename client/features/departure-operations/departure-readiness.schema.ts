import { z } from "zod";

const DepartureReadinessBlockerSchema = z.object({
  type: z.enum([
    "active_hold",
    "cancellation",
    "outgoing_change",
    "incoming_change",
  ]),
  bookingId: z.uuid(),
  bookingCode: z.string(),
  sourceDepartureId: z.uuid(),
  proposedDepartureId: z.uuid().optional(),
  requestId: z.uuid().optional(),
  holdExpiresAt: z.iso.datetime().optional(),
  expiresOn: z.iso.date().optional(),
});

export const DepartureReadinessSchema = z.object({
  departureId: z.uuid(),
  ready: z.boolean(),
  blockers: z.array(DepartureReadinessBlockerSchema),
  manifestRevision: z.string(),
  unmarkedPassengers: z.number().int().nonnegative(),
});
