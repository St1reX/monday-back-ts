import type { StatusResponse } from '../../../statuses/types/responses/statuses.response.types.js';

export type TicketMessageResponse = {
    id: number;
    sender: string | null;
    userId: number;
    text: string;
    isAdmin: boolean;
    createdAt: string;
};

export type TicketDepartmentResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
    color: string | null;
};

export type TicketResponse = {
    id: string;
    title: string;
    departmentId: number | null;
    department: TicketDepartmentResponse | null;
    status: StatusResponse;
    createdBy: string | null;
    creatorId: number;
    messages: TicketMessageResponse[];
    createdAt: string;
    updatedAt: string;
    closedAt: string | null;
};

export type DeleteTicketResponse = {
    message: string;
};
