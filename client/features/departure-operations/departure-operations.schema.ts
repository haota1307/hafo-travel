import { z } from "zod";

import {
  MeetingPointOptionSchema,
  MeetingPointSchema,
} from "@/features/catalogs/meeting-points.schema";
import { DepartureMeetingSchema } from "./departure-meeting.schema";

export const caseStatus = z.enum([
  "awaiting_contact",
  "awaiting_response",
  "change_requested",
  "refund_requested",
  "awaiting_refund",
  "review",
  "resolved",
]);

export const contactChoice = caseStatus.extract([
  "change_requested",
  "refund_requested",
  "awaiting_response",
]);

const caseKey = z.object({ departureId: z.uuid(), bookingId: z.uuid() });

export const caseList = z.object({
  completed: z.boolean(),
  total: z.number(),
  pending: z.number(),
  awaitingRefund: z.number(),
  resolved: z.number(),
  overdue: z.number(),
  items: z.array(
    caseKey.extend({
      departureCode: z.string(),
      bookingCode: z.string(),
      name: z.string(),
      status: caseStatus,
      reconciliationRequired: z.boolean(),
      outcome: z
        .enum([
          "changed",
          "changed_refunded",
          "fully_refunded",
          "cancelled_without_refund",
        ])
        .optional(),
      retainedVnd: z.number().optional(),
      operatorName: z.string().optional(),
      dueAt: z.string().optional(),
      overdue: z.boolean(),
      escalation: z.boolean(),
      directContact: z.boolean(),
      contactPhone: z.string().nullish(),
      contactEmail: z.string().nullish(),
      cancellationEmailFailed: z.boolean().optional(),
      bookingStatus: z.string(),
      history: z.array(
        z.object({
          actorUserId: z.string(),
          at: z.string(),
          note: z.string().optional(),
          appointment: z.string().optional(),
          choice: z.string().optional(),
          operatorName: z.string().optional(),
        }),
      ),
    }),
  ),
});

export type CancellationCase = z.infer<typeof caseList>["items"][number];

export const caseUpdate = z.union([
  z.object({
    cases: z.array(caseKey).min(1),
    operatorId: z.string().nullable(),
  }),
  caseKey.extend({
    note: z.string().trim().min(1).max(1000),
    appointment: z.string().optional(),
    choice: contactChoice.optional(),
  }),
]);

export type CaseUpdate = z.infer<typeof caseUpdate>;

export const DepartureOperationStatusSchema = z.enum([
  "preparing",
  "gathering",
  "departed",
  "completed",
  "cancelled",
]);

export const DepartureOperationSchema = z.object({
  id: z.uuidv4(),
  code: z.string().min(1),
  tourId: z.uuidv4(),
  tourTitle: z.string(),
  departureDate: z.iso.date(),
  capacity: z.int().positive(),
  expectedReturnDate: z.string().nullish(),
  previouslyCompleted: z.boolean().optional(),
  returnOverdue: z.boolean().optional(),
  confirmedSeats: z.int().nonnegative(),
  completePassengers: z.int().nonnegative(),
  missingPassengers: z.int().nonnegative(),
  presentPassengers: z.int().nonnegative().default(0),
  absentPassengers: z.int().nonnegative().default(0),
  unmarkedPassengers: z.int().nonnegative().default(0),
  operationStatus: DepartureOperationStatusSchema,
  operationRevision: z.int().nonnegative(),
  canCancel: z.boolean().optional(),
  canStartGathering: z.boolean(),
  meeting: DepartureMeetingSchema.nullish(),
  meetingPointSource: MeetingPointOptionSchema.nullish(),
  meetingPointCurrent: MeetingPointSchema.nullish(),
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
  sortOrder?: "asc" | "desc";
  operationStatus?: DepartureOperationStatus;
  includePast?: boolean;
  mine?: boolean;
  missingPassengers?: boolean;
  missingMeeting?: boolean;
  excludeDeparted?: boolean;
  hasConfirmedBookings?: boolean;
};

export const CancellationImpactSchema = z.object({
  pending: z.int(),
  confirmed: z.int(),
  passengers: z.int(),
  retainedVnd: z.int().optional(),
});
export const CancellationPreviewSchema = CancellationImpactSchema.extend({
  impactRevision: z.string().length(64),
});
export const CancellationReasonSchema = z.enum([
  "insufficient_guests",
  "weather",
  "vehicle",
  "supplier",
  "plans",
  "authority",
  "other",
]);
export const CancellationDetailsSchema = z.object({
  reason: CancellationReasonSchema,
  explanation: z.string().trim().min(1).max(1000),
  internalNote: z.string().trim().max(1000).optional(),
});
export const CancellationInputSchema = CancellationDetailsSchema.extend({
  impactRevision: z.string().length(64),
});

export const taskInput = z.object({
  kind: z.enum([
    "complaint",
    "incident",
    "invoice",
    "compensation",
    "dispute",
    "debt",
    "refund",
    "reconciliation",
    "supplier",
    "advance",
    "reimbursement",
    "remittance",
  ]),
  party: z.string().trim().min(1).max(200).optional(),
  content: z.string().trim().min(1).max(1000),
  operatorId: z.string().min(1),
  dueDate: z.iso.date(),
  bookingId: z.uuid().optional(),
  amountVnd: z.int().nonnegative().optional(),
  transactionId: z.uuid().optional(),
  proof: z.string().startsWith("data:").optional(),
});

export const taskStatus = z.enum(["pending", "processing", "completed"]);

export type TaskInput = z.infer<typeof taskInput>;

export const taskSummaries = z.object({
  canViewAll: z.boolean().default(false),
  progress: z.record(z.uuid(), z.object({ open: z.int(), overdue: z.int() })),
  items: z.array(
    taskInput.pick({ kind: true, content: true }).extend({
      id: z.uuid(),
      departureId: z.uuid(),
      departureCode: z.string(),
      operatorId: z.string(),
      dueDate: z.union([z.iso.date(), z.literal("")]),
      operatorName: z.string(),
      status: taskStatus,
      mine: z.boolean(),
      overdue: z.boolean(),
      dueToday: z.boolean(),
    }),
  ),
});

export type TaskSummary = z.infer<typeof taskSummaries>["items"][number];

export const taskUpdate = z.object({
  taskId: z.uuid(),
  revision: z.int(),
  status: taskStatus,
  operatorId: z.string().optional(),
  dueDate: z.iso.date().optional(),
  reason: z.string().trim().max(1000).optional(),
  result: z.string().trim().max(1000).optional(),
  amountVnd: z.int().positive().optional(),
  proof: taskInput.shape.proof,
});

const taskHistory = z.array(
  z.object({
    actorUserId: z.string(),
    occurredAt: z.iso.datetime(),
    operatorName: z.string(),
    dueDate: z.iso.date(),
    status: taskStatus,
    reason: z.string().optional(),
    result: z.string().optional(),
    amountVnd: z
      .int()
      .nonnegative()
      .nullish()
      .transform((value) => value ?? undefined),
    proofId: z.uuid().optional(),
  }),
);

export const taskList = z.object({
  completionRevision: z.string().optional(),
  needsHandover: z.boolean().optional(),
  cashReceipts: z
    .array(
      z.object({
        bookingId: z.uuid(),
        transactionId: z.uuid(),
        holderId: z.string(),
        bookingCode: z.string(),
        amountVnd: z.int().positive(),
      }),
    )
    .optional(),
  obligations: z
    .array(
      z.object({
        kind: z.enum(["debt", "refund", "reconciliation"]),
        bookingId: z.uuid(),
        bookingCode: z.string(),
        amountVnd: z.int().nonnegative(),
        transactionId: z.uuid().optional(),
        paymentId: z.uuid().optional(),
      }),
    )
    .optional(),
  items: z.array(
    taskInput
      .omit({ proof: true })
      .extend({
        id: z.uuid(),
        departureId: z.uuid(),
        operatorName: z.string(),
        revision: z.int(),
        status: taskStatus,
        overdue: z.boolean().default(false),
        holderId: z.string().optional(),
        historyJson: z.string(),
        result: z.string().optional(),
      })
      .transform(({ historyJson, ...task }) => ({
        ...task,
        history: taskHistory.parse(JSON.parse(historyJson)),
      })),
  ),
});

export const taskProof = z.object({
  proof: z.string().regex(/^data:(image\/(jpeg|png)|application\/pdf);base64,/),
});

export type DepartureTask = z.infer<typeof taskList>["items"][number];
export type TaskUpdate = z.infer<typeof taskUpdate>;

export const DepartureCompletionHistorySchema = z.object({
  shortageExplanation: z.string().trim().max(1000).optional(),
  shortageResolution: z.string().trim().max(1000).optional(),
  tasks: z.array(taskInput).optional(),
  actualReturnAt: z.iso.datetime({ offset: true }),
  outcome: z.enum(["planned", "changed", "incident"]),
  dateReason: z.string().trim().max(1000).optional(),
  description: z.string().trim().max(1000).optional(),
  exceptions: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(1000).optional(),
  returned: z.boolean(),
  passengersAccountedFor: z.boolean(),
  safetyControlled: z.boolean(),
  emergenciesReceived: z.boolean(),
});

export const DepartureCompletionSchema =
  DepartureCompletionHistorySchema.extend({
    completionRevision: z.string().length(64),
    collectionsRecorded: z.boolean(),
    cashReceipted: z.boolean(),
    hasShortage: z.boolean(),
    shortageApproved: z.boolean().optional(),
  });

export type DepartureCompletionInput = z.infer<
  typeof DepartureCompletionSchema
>;
