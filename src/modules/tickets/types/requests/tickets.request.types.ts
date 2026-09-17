import type { z } from 'zod';
import type {
    addTicketMessageSchema,
    createTicketSchema,
    patchTicketStatusSchema,
} from '../../schemas/tickets.schema.js';

export type CreateTicketRequest = z.infer<typeof createTicketSchema>;

export type AddTicketMessageRequest = z.infer<typeof addTicketMessageSchema>;

export type PatchTicketStatusRequest = z.infer<typeof patchTicketStatusSchema>;
