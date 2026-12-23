import { z } from "zod";

import { DepartureMeetingSchema } from "./departure-meeting.schema";

export const DepartureOperationStatusSchema = z.enum([
  "preparing",
  "gathering",
  "departed",
]);

export const DepartureOperationSchema = z.object({
  id: z.uuidv4(),
  code: z.string().min(1),
  tourId: z.uuidv4(),
  tourTitle: z.string(),
  departureDate: z.iso.date(),
  capacity: z.int().positive(),
  confirmedSeats: z.int().nonnegative(),
  completePassengers: z.int().nonnegative(),
  missingPassengers: z.int().nonnegative(),
  presentPassengers: z.int().nonnegative().default(0),
  absentPassengers: z.int().nonnegative().default(0),
  unmarkedPassengers: z.int().nonnegative().default(0),
  operationStatus: DepartureOperationStatusSchema,
  operationRevision: z.int().nonnegative(),
  canStartGathering: z.boolean(),
  meeting: DepartureMeetingSchema.nullish(),
  meetingRevision: z.int().nonnegative(),
  meetingScheduleChanged: z.boolean().optional(),
  operatorId: z.string().optional(),
  operatorName: z.string().optional(),
});

const DepartureOperatorSchema = z.object({
  userId: z.string().min(1),
  name: z.string().min(1),
});

export const DepartureOperatorsSchema = z.object({
  items: z.array(DepartureOperatorSchema),
});

export const DepartureOperatorChangeSchema = z.object({
  before: z.object({ name: z.string() }).nullable(),
  after: z.object({ name: z.string() }).nullable(),
});

export const DepartureOperationListSchema = z.object({
  items: z.array(DepartureOperationSchema),
  total: z.int().nonnegative(),
});

export const DepartureOperationOverviewSchema = z.object({
  dateFrom: z.iso.date(),
  dateTo: z.iso.date(),
  missingMeetingDepartures: z.int().nonnegative(),
  missingPassengers: z.int().nonnegative(),
});

export const DepartureOperationLinkFiltersSchema = z
  .object({
    dateFrom: z.iso.date().optional(),
    dateTo: z.iso.date().optional(),
    excludeDeparted: z.literal("true").optional(),
    hasConfirmedBookings: z.literal("true").optional(),
    missingMeeting: z.literal("true").optional(),
    missingPassengers: z.literal("true").optional(),
  })
  .refine(({ dateFrom, dateTo }) => !dateFrom || !dateTo || dateFrom <= dateTo);

export type DepartureOperationLinkFilters = z.infer<
  typeof DepartureOperationLinkFiltersSchema
>;

export const DepartureOperationHistorySchema = z.object({
  items: z.array(
    z.object({
      id: z.uuidv4(),
      occurredAt: z.iso.datetime(),
      actorUserId: z.string().optional(),
      action: z.string(),
      detailsJson: z.string(),
    }),
  ),
});

export type DepartureOperation = z.infer<typeof DepartureOperationSchema>;
export type DepartureOperationStatus = z.infer<
  typeof DepartureOperationStatusSchema
>;

export type DepartureOperationListInput = {
  locale: string;
  page: number;
  limit: number;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  operationStatus?: DepartureOperationStatus;
  includePast?: boolean;
  mine?: boolean;
  missingPassengers?: boolean;
  missingMeeting?: boolean;
  excludeDeparted?: boolean;
  hasConfirmedBookings?: boolean;
};
