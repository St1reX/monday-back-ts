import { z } from 'zod';

export const ticketIdSchema = z.object({
    id: z.string().trim().min(1),
});

export const createTicketSchema = z.object({
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    departmentId: z.coerce.number().int().positive().optional(),
});

export const addTicketMessageSchema = z.object({
    text: z.string().trim().min(1),
});

export const patchTicketStatusSchema = z.object({
    status: z.string().trim().min(1),
});
