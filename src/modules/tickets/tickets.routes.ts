import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { TicketsController } from './tickets.controller.js';

const canReadTickets = requireModule([
    { module: modules.tickets, level: accessLevels.read },
]);
const canWriteTickets = requireModule([
    { module: modules.tickets, level: accessLevels.write },
]);
const canManageTickets = requireModule([
    { module: modules.tickets, level: accessLevels.manage },
]);

const ticketsRouter = Router();
const ticketsController = new TicketsController();

ticketsRouter.get('/', canReadTickets, ticketsController.getTickets);
ticketsRouter.get('/statuses', canReadTickets, ticketsController.getStatuses);
ticketsRouter.post('/', canWriteTickets, ticketsController.createTicket);
ticketsRouter.post('/:id/messages', canWriteTickets, ticketsController.addTicketMessage);
ticketsRouter.patch('/:id/status', canWriteTickets, ticketsController.patchTicketStatus);
ticketsRouter.delete('/:id', canManageTickets, ticketsController.deleteTicket);

export default ticketsRouter;
