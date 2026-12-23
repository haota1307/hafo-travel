import { z } from "zod";
import { DepartureOperationStatusSchema } from "@/features/departure-operations/departure-operations.schema";

export const DepartureStatusSchema = z.enum(["open", "closed"]);

export const DepartureListSortSchema = z.object({
  sortBy: z.enum([
    "tourTitle",
    "departureDate",
    "capacity",
    "priceVnd",
    "status",
  ]),
  sortOrder: z.enum(["asc", "desc"]),
});

export const DEPARTURE_BULK_LIMIT = 100;

const departureDateSchema = z.iso
  .date()
  .refine((date) => !date.startsWith("0000"));

const departurePriceSchema = z.int().min(0).max(0xffffffff);

export const WriteDepartureSchema = z.object({
  tourId: z.uuidv4(),
  departureDate: departureDateSchema,
  capacity: z.int().min(1).max(0x7fffffff),
  priceVnd: departurePriceSchema,
  childPriceVnd: departurePriceSchema.nullish(),
  infantPriceVnd: departurePriceSchema.nullish(),
  status: DepartureStatusSchema,
});

export const DepartureSchema = WriteDepartureSchema.extend({
  id: z.uuidv4(),
  code: z.string().min(1),
  tourTitle: z.string(),
  operationStatus: DepartureOperationStatusSchema.optional(),
  tourDeleted: z.boolean().default(false),
  childPriceVnd: departurePriceSchema.optional(),
  infantPriceVnd: departurePriceSchema.optional(),
  heldSeats: z.int().nonnegative(),
  confirmedSeats: z.int().nonnegative(),
  remainingSeats: z.int().nonnegative(),
});

export const TourDepartureSchema = DepartureSchema.pick({
  id: true,
  code: true,
  departureDate: true,
  priceVnd: true,
  childPriceVnd: true,
  infantPriceVnd: true,
}).extend({
  remainingSeats: DepartureSchema.shape.remainingSeats.optional(),
});

export const DepartureListSchema = z.object({
  items: z.array(DepartureSchema),
  total: z.int().nonnegative(),
});

export const DepartureTourOptionsSchema = z.object({
  items: z.array(z.object({ id: z.uuidv4(), title: z.string() })),
});

export const DepartureBatchSchema = z.object({
  ids: z.array(z.uuidv4()).min(1).max(DEPARTURE_BULK_LIMIT),
});

export const DeleteDeparturesResultSchema = z.object({
  deleted: z.int().nonnegative(),
});

export const UpdateDepartureStatusSchema = DepartureBatchSchema.extend({
  status: DepartureStatusSchema,
});

export const UpdateDepartureStatusResultSchema = z.object({
  updatedCount: z.int().nonnegative(),
});

export type Departure = z.infer<typeof DepartureSchema>;
export type TourDeparture = z.infer<typeof TourDepartureSchema>;

export type DepartureStatus = z.infer<typeof DepartureStatusSchema>;

export type WriteDeparture = z.infer<typeof WriteDepartureSchema>;

export type UpdateDepartureStatus = z.infer<typeof UpdateDepartureStatusSchema>;

export type DepartureListInput = {
  locale: string;
  page: number;
  limit: number;
  search?: string;
  status?: DepartureStatus;
  upcoming?: boolean;
  sort?: z.infer<typeof DepartureListSortSchema>;
};
