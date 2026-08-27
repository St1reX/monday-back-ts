import { z } from "zod";
import {
  nonEmptyPatchSchema,
  nonEmptyStringSchema,
  positiveIntSchema,
} from "../../../shared/schemas/common.schema.js";

export const projectIdSchema = z.object({
  id: nonEmptyStringSchema,
});

export const projectCommentIdSchema = z.object({
  commentId: positiveIntSchema,
});

export const projectAssigneeIdSchema = z.object({
  userId: positiveIntSchema,
});

export const getProjectsQuerySchema = z.object({
  status: nonEmptyStringSchema.optional(),
});

export const createProjectSchema = z.object({
  title: nonEmptyStringSchema,
  description: z.string().trim().optional(),
  status: nonEmptyStringSchema.optional(),
  assignees: z.array(positiveIntSchema).optional(),
});

export const patchProjectSchema = nonEmptyPatchSchema(
  createProjectSchema,
  "Brak pól do aktualizacji.",
);

export const addProjectCommentSchema = z.object({
  comment: nonEmptyStringSchema,
});

export const assignProjectSchema = z.object({
  userId: positiveIntSchema,
});
