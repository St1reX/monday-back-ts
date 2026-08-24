import { z } from 'zod';
import { nonEmptyStringSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';

export const ticketIdSchema = z.object({
    id: nonEmptyStringSchema,
});

export const createTicketSchema = z.object({
    title: nonEmptyStringSchema,
    description: nonEmptyStringSchema,
    departmentId: positiveIntSchema.optional(),
});

export const addTicketMessageSchema = z.object({
    text: nonEmptyStringSchema,
});

export const patchTicketStatusSchema = z.object({
    status: nonEmptyStringSchema,
});
