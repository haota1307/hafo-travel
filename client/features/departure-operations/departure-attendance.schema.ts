import { z } from "zod";

export const DepartureAttendanceStatusSchema = z.enum([
  "unmarked",
  "present",
  "absent",
]);

export type DepartureAttendanceStatus = z.infer<
  typeof DepartureAttendanceStatusSchema
>;

export const DepartureAttendanceInputSchema = z.object({
  bookingId: z.uuidv4(),
  rowKey: z.string().min(1).max(64).optional(),
  status: DepartureAttendanceStatusSchema,
});

export type DepartureAttendanceInput = z.infer<
  typeof DepartureAttendanceInputSchema
>;

export const DepartureAttendanceHistorySchema = z.object({
  bookingCode: z.string(),
  changes: z.array(
    z.object({
      rowKey: z.string(),
      passengerName: z.string().optional(),
      ageGroup: z.enum(["adult", "child", "infant"]),
      before: DepartureAttendanceStatusSchema,
      after: DepartureAttendanceStatusSchema,
    }),
  ),
});
