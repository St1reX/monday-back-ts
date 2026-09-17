import type { NextFunction, Request, Response } from 'express';
import {
    addTicketMessageSchema,
    createTicketSchema,
    patchTicketStatusSchema,
    ticketIdSchema,
} from './schemas/tickets.schema.js';
import { TicketsService } from './tickets.service.js';
import type { StatusResponse } from '../statuses/types/responses/statuses.response.types.js';
import type {
    DeleteTicketResponse,
    TicketMessageResponse,
    TicketResponse,
} from './types/responses/tickets.response.types.js';

const ticketsService = new TicketsService();

export class TicketsController {
    async getTickets(
        req: Request,
        res: Response<TicketResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const tickets = await ticketsService.getTickets(req.session.user!);

            res.json(tickets);
        } catch (error) {
            next(error);
        }
    }

    async getStatuses(
        _req: Request,
        res: Response<StatusResponse[]>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const statuses = await ticketsService.getStatuses();

            res.json(statuses);
        } catch (error) {
            next(error);
        }
    }

    async createTicket(
        req: Request,
        res: Response<TicketResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = createTicketSchema.parse(req.body);
            const ticket = await ticketsService.createTicket(input, req.session.user!);

            res.status(201).json(ticket);
        } catch (error) {
            next(error);
        }
    }

    async addTicketMessage(
        req: Request,
        res: Response<TicketMessageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = ticketIdSchema.parse(req.params);
            const input = addTicketMessageSchema.parse(req.body);
            const message = await ticketsService.addTicketMessage(params.id, input, req.session.user!);

            res.status(201).json(message);
        } catch (error) {
            next(error);
        }
    }

    async patchTicketStatus(
        req: Request,
        res: Response<TicketResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = ticketIdSchema.parse(req.params);
            const input = patchTicketStatusSchema.parse(req.body);
            const ticket = await ticketsService.patchTicketStatus(params.id, input, req.session.user!);

            res.json(ticket);
        } catch (error) {
            next(error);
        }
    }

    async deleteTicket(
        req: Request,
        res: Response<DeleteTicketResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const params = ticketIdSchema.parse(req.params);

            await ticketsService.deleteTicket(params.id, req.session.user!);

            res.json({ message: 'Ticket successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
