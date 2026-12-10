import { z } from "zod";
import {
  DepartureChoiceSchema,
  DepartureSnapshotSchema,
} from "@/features/departures/departure-selection";
import { TourLocaleSchema } from "@/features/tours/tours.schema";
import { isPhoneNumber } from "@/lib/phone-number";
import { isInquiryContactNameLengthValid } from "./inquiry-contact.schema";

export const InquiryStatusSchema = z.enum(["new", "working", "closed"]);

const InquiryContactSchema = z.object({
  name: z.string().trim().min(1).refine(isInquiryContactNameLengthValid),
  email: z.string().trim().pipe(z.email().max(254)).optional(),
  phoneNumber: z.string().trim().refine(isPhoneNumber).optional(),
  message: z.string().trim().max(5000).optional(),
  retreatSlug: z.string().trim().max(120).optional(),
});

export const SubmitInquirySchema = InquiryContactSchema.extend({
  departureSelection: DepartureChoiceSchema.safeExtend({
    locale: TourLocaleSchema,
  }).optional(),
});

export type SubmitInquiryInput = z.infer<typeof SubmitInquirySchema>;

export const InquiryProcessingSchema = z.object({
  status: InquiryStatusSchema.optional(),
  ownerUserId: z.string().optional(),
  followUp: z.iso.date().or(z.literal("")).optional(),
  note: z.string().trim().max(2000).optional(),
});

export type InquiryProcessingInput = z.infer<typeof InquiryProcessingSchema>;

export type CreateInquiryInput = z.infer<typeof InquiryContactSchema> &
  InquiryProcessingInput;

export type UpdateInquiriesInput = { ids: string[] } & (
  { status: z.infer<typeof InquiryStatusSchema> } | { ownerUserId: string }
);

export const InquirySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.string().optional(),
  phoneNumber: z.string().optional(),
  message: z.string().optional(),
  retreatSlug: z.string().optional(),
  departureSelection: DepartureSnapshotSchema.optional(),
  status: InquiryStatusSchema,
  ownerUserId: z.string().optional(),
  ownerName: z.string().optional(),
  followUp: z.string().optional(),
  note: z.string().optional(),
  createdAt: z.iso.datetime(),
});

export type Inquiry = z.infer<typeof InquirySchema>;

export type InquiryListParams = {
  page: number;
  limit: number;
  search: string;
  status: string[];
  owner: string[];
  queue?: "unassigned" | "follow-up";
  sortBy?: "name" | "retreatSlug" | "ownerName" | "createdAt" | "status";
  sortOrder?: "asc" | "desc";
};

export const InquiryIdResultSchema = InquirySchema.pick({ id: true });

export const InquiryListSchema = z.object({
  items: z.array(InquirySchema),
  total: z.number().int().nonnegative(),
  statusCounts: z
    .array(
      z.object({
        status: InquiryStatusSchema,
        count: z.number().int().nonnegative(),
      }),
    )
    .default([]),
  ownerCounts: z
    .array(
      z.object({
        userId: z.string(),
        name: z.string(),
        count: z.number().int().nonnegative(),
      }),
    )
    .default([]),
});

export const InquiryOwnersSchema = z.object({
  items: z.array(z.object({ userId: z.string(), name: z.string() })),
});

export const InquiryOverviewSchema = z.object({
  newCount: z.number().int().nonnegative(),
  unassignedCount: z.number().int().nonnegative(),
  followUpCount: z.number().int().nonnegative(),
  recent: z.array(InquirySchema),
});

export const UpdateInquiriesResultSchema = z.object({
  updated: z.number().int().nonnegative(),
});

export const DeleteInquiriesResultSchema = z.object({
  deleted: z.number().int().nonnegative(),
});
