import { z } from "zod";

export const fullNameMaxLength = 201;

export const FullNameSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => [...value].length <= fullNameMaxLength);
