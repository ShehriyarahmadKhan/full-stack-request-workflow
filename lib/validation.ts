import { z } from "zod";
import { STATUSES } from "./types";

/** PRD User Story 1: title + description are required. */
export const createRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(120, "Title must be at most 120 characters."),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters.")
    .max(2000, "Description must be at most 2000 characters."),
});

/**
 * PATCH /api/requests/[id] body. The target status is validated here;
 * whether that transition is legal for this request / role is checked
 * separately by lib/workflow.ts (a state error, not a shape error).
 * A reason is required when rejecting, so the creator knows why.
 */
export const transitionSchema = z
  .object({
    status: z.enum(STATUSES, "status must be a valid request status."),
    rejectionReason: z
      .string()
      .trim()
      .max(500, "Rejection reason must be at most 500 characters.")
      .optional()
      .nullable(),
    note: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) =>
      data.status !== "Rejected" ||
      (data.rejectionReason && data.rejectionReason.length >= 3),
    {
      message: "A rejection reason of at least 3 characters is required.",
      path: ["rejectionReason"],
    },
  );

/** ?status= filter on GET /api/requests. */
export const listQuerySchema = z.object({
  status: z.enum(STATUSES).optional(),
  createdBy: z.string().trim().min(1).optional(),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type TransitionInput = z.infer<typeof transitionSchema>;
