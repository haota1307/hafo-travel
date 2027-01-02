import { z } from "zod";

export type OperationScope =
  "sagas" | "bookings" | "departures" | "payments" | "refunds";

export const OperationProgressSchema = z.object({
  items: z.array(
    z.object({
      operation: z.enum([
        "adjustment",
        "checkout",
        "closePayment",
        "departureChange",
        "transfer",
        "refund",
        "cancellation",
        "cancelBooking",
      ]),
      status: z.enum([
        "syncing",
        "review",
        "completed",
        "pending",
        "failed",
        "requires_intervention",
      ]),
      adjustmentId: z.uuid().optional(),
      step: z.string().optional(),
      reference: z.string().optional(),
      runId: z.uuid().optional(),
    }),
  ),
});

export type OperationItem = z.infer<
  typeof OperationProgressSchema
>["items"][number];

export const SagaNameSchema = z.enum([
  "BookingCheckoutSaga",
  "BookingPaymentSettlementSaga",
  "DepartureCancellationSaga",
  "DepartureCancellationBookingSaga",
  "BookingDepartureChangeSaga",
  "BookingRefundSaga",
]);

export const SagaStatusSchema = z.enum([
  "processing",
  "waiting",
  "intervention",
  "completed",
]);

const SagaItemSchema = z.object({
  id: z.uuid(),
  name: SagaNameSchema,
  references: z.array(z.string()),
  step: z.string(),
  status: SagaStatusSchema,
  attempts: z.int().nonnegative(),
  updatedAt: z.iso.datetime(),
});

export const SagaPageSchema = z.object({
  items: z.array(SagaItemSchema),
  total: z.int().nonnegative(),
  statistics: z.record(SagaStatusSchema, z.int().nonnegative()),
});

export type SagaItem = z.infer<typeof SagaItemSchema>;

const RunStatus = z.enum([
  "pending",
  "running",
  "waiting",
  "succeeded",
  "failed",
  "reconciling",
  "compensating",
  "compensated",
  "compensation_failed",
]);

const StepStatus = z.enum([
  "pending",
  "running",
  "waiting",
  "succeeded",
  "failed",
  "reconciling",
  "verifying",
  "skipped",
]);

const Direction = z.enum(["execute", "compensate"]);

const SagaRunSchema = z.object({
  id: z.uuid(),
  references: z.array(z.string()),
  bookingId: z.uuid().optional(),
  status: RunStatus,
});

export const SagaInterventionSchema = z.object({
  at: z.iso.datetime(),
  actor: z.string(),
  reason: z.string(),
  step: z.string(),
  action: z.enum(["retry", "retryCompensation", "verify", "confirm"]),
  direction: Direction,
  outcome: z.enum(["succeeded", "failed", "unknown", "scheduled"]).optional(),
});

export const SagaDecisionSchema = z.object({
  step: z.string(),
  direction: Direction,
  action: z.enum(["retry", "verify", "confirm"]),
  revision: z.int().nonnegative(),
  reason: z.string().trim().min(1).max(500),
});

export type SagaDecision = z.infer<typeof SagaDecisionSchema>;

export const SagaDetailSchema = SagaRunSchema.extend({
  name: SagaNameSchema,
  startedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  revision: z.int().nonnegative(),
  parentId: z.uuid().optional(),
  children: z.array(SagaRunSchema),
  steps: z.array(
    z.object({
      name: z.string(),
      service: z.string(),
      status: StepStatus,
      attempts: z.int().nonnegative(),
      compensationStatus: StepStatus.optional(),
      compensationAttempts: z.int().nonnegative().optional(),
      history: z.array(
        z.object({
          at: z.iso.datetime(),
          direction: Direction,
          attempt: z.int().nonnegative(),
          status: StepStatus,
          error: z
            .enum([
              "response_lost",
              "signal_timeout",
              "lease_expired",
              "transient",
              "rejected",
              "expired",
            ])
            .optional(),
        }),
      ),
    }),
  ),
  signalTraces: z.array(
    z.object({
      receivedAt: z.iso.datetime(),
      step: z.string(),
      status: z.enum(["succeeded", "rejected"]),
      reason: z.enum(["late", "conflict"]),
    }),
  ),
  target: z
    .object({
      step: z.string(),
      direction: Direction,
      action: z.enum(["retry", "verify"]),
      outcome: z.enum(["succeeded", "failed"]).optional(),
    })
    .optional(),
  interventions: z.array(SagaInterventionSchema),
});

export type SagaDetail = z.infer<typeof SagaDetailSchema>;

export type SagaListParams = {
  page: number;
  limit: number;
  search: string;
  names: string[];
  statuses: string[];
  from?: string;
  to?: string;
};
