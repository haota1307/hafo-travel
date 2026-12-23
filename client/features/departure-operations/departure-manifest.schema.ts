import { z } from "zod";

import {
  passengerGroups,
  passengerSchema,
} from "@/features/bookings/bookings.schema";

import { DepartureAttendanceStatusSchema } from "./departure-attendance.schema";

const departureManifestRowSchema = passengerSchema
  .omit({ id: true, name: true })
  .extend({
    key: z.string().min(1),
    attendanceStatus: DepartureAttendanceStatusSchema.default("unmarked"),
    passengerId: z.uuidv4().optional(),
    slotKey: z.string().min(1).optional(),
    ageGroup: z.enum(passengerGroups),
    name: z.string().trim().min(1).optional(),
  });

export const DepartureManifestSchema = z.object({
  groups: z.array(
    z.object({
      bookingId: z.uuidv4(),
      bookingCode: z.string(),
      contactName: z.string(),
      contactPhone: z.string().optional(),
      contactEmail: z.string().optional(),
      remainingVnd: z.int().nonnegative(),
      pendingRequest: z
        .object({
          id: z.uuidv4(),
          type: z.enum(["cancellation", "departure_change"]),
        })
        .nullish(),
      guestAgeRules: z
        .object({ childMinAge: z.number(), adultMinAge: z.number() })
        .optional(),
      rows: z.array(departureManifestRowSchema),
    }),
  ),
});

export type DepartureManifestGroup = z.infer<
  typeof DepartureManifestSchema
>["groups"][number];

export type DeparturePassengerAction = "add" | "edit" | "replace" | "remove";

export type DeparturePassengerInput = {
  action: DeparturePassengerAction;
  passengerId?: string;
  confirmPresentRemoval?: boolean;
  passenger?: Omit<z.infer<typeof passengerSchema>, "id">;
};
