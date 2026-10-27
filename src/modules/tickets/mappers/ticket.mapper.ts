import { toStatusResponse } from '../../statuses/mappers/status.mapper.js';
import moment from '../../../shared/utils/date/formatDate.js';
import type {
    TicketMessageWithUser,
    TicketWithDetails,
} from '../repository/tickets.repository.js';
import type {
    TicketMessageResponse,
    TicketResponse,
} from '../types/responses/tickets.response.types.js';

export function toTicketResponse(ticket: TicketWithDetails): TicketResponse {
    return {
        id: ticket.id,
        title: ticket.title,
        departmentId: ticket.departmentId,
        department: ticket.department,
        status: toStatusResponse(ticket.workflowStatus),
        createdBy: ticket.creator?.username || null,
        creatorId: ticket.createdBy,
        messages: ticket.messages.map(toTicketMessageResponse),
        createdAt: moment(ticket.createdAt).toISOString(),
        updatedAt: moment(ticket.updatedAt).toISOString(),
        closedAt: ticket.closedAt
            ? moment(ticket.closedAt).toISOString()
            : null,
    };
}

export function toTicketMessageResponse(
    message: TicketMessageWithUser,
): TicketMessageResponse {
    return {
        id: message.id,
        sender: message.user?.username || null,
        userId: message.userId,
        text: message.text,
        isAdmin: message.isAdmin,
        createdAt: moment(message.createdAt).toISOString(),
    };
}
