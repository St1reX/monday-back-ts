import { randomBytes } from 'node:crypto';
import type { AppUser } from '../../types/appUser.types.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { accessLevels, hasRequiredAccessLevel } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { toStatusResponse } from '../statuses/mappers/status.mapper.js';
import { ticketStatusCodes } from './constants/tickets.const.js';
import {
    toTicketMessageResponse,
    toTicketResponse,
} from './mappers/ticket.mapper.js';
import { TicketsRepository } from './repository/tickets.repository.js';
import type {
    AddTicketMessageRequest,
    CreateTicketRequest,
    PatchTicketStatusRequest,
} from './types/requests/tickets.request.types.js';
import type {
    TicketMessageResponse,
    TicketResponse,
} from './types/responses/tickets.response.types.js';
import type { StatusResponse } from '../statuses/types/responses/statuses.response.types.js';

const ticketsRepository = new TicketsRepository();

export class TicketsService {
    /** Zwraca zgłoszenia od najnowszych; uprawnienie tickets.manage udostępnia wszystkie, pozostali widzą własne. */
    async getTickets(user: AppUser): Promise<TicketResponse[]> {
        const tickets = await ticketsRepository.findTickets({
            userId: user.id,
            canManageTickets: this.canManageTickets(user),
        });

        return tickets.map(toTicketResponse);
    }

    /** Zwraca aktywne globalne statusy zgłoszeń, uporządkowane według kolejności i ID. */
    async getStatuses(): Promise<StatusResponse[]> {
        const statuses = await ticketsRepository.findStatuses();

        return statuses.map(toStatusResponse);
    }

    /**
     * Tworzy zgłoszenie z wygenerowanym ID i pierwszą wiadomością w jednej transakcji po sprawdzeniu opcjonalnego działu.
     * Używa aktywnego statusu domyślnego lub statusu new, a wiadomość oznacza jako administracyjną dla tickets.manage.
     */
    async createTicket(input: CreateTicketRequest, user: AppUser): Promise<TicketResponse> {
        if (input.departmentId) {
            await this.ensureDepartmentExists(input.departmentId);
        }

        const defaultStatus = await this.ensureDefaultStatusExists();
        const ticket = await ticketsRepository.createTicket({
            id: this.createTicketId(),
            userId: user.id,
            statusId: defaultStatus.id,
            data: input,
            isAdminMessage: this.canManageTickets(user),
        });

        return toTicketResponse(ticket);
    }

    /** Dodaje wiadomość autora zgłoszenia lub użytkownika z tickets.manage; odpowiedź zarządzającego zmienia status new na inProgress w tej samej transakcji. */
    async addTicketMessage(
        id: string,
        input: AddTicketMessageRequest,
        user: AppUser,
    ): Promise<TicketMessageResponse> {
        const ticket = await this.ensureUserCanAccessTicket(id, user);
        const isAdminMessage = this.canManageTickets(user);
        const inProgressStatus = isAdminMessage && ticket.workflowStatus.code === ticketStatusCodes.new
            ? await this.ensureStatusExists(ticketStatusCodes.inProgress)
            : null;

        const message = await ticketsRepository.addMessage({
            ticketId: id,
            userId: user.id,
            text: input.text,
            isAdmin: isAdminMessage,
            nextStatusId: inProgressStatus?.id,
        });

        return toTicketMessageResponse(message);
    }

    /**
     * Zmienia status dostępnego zgłoszenia; użytkownik bez tickets.manage może wybrać wyłącznie status końcowy.
     * Status końcowy zapisuje bieżącą datę zamknięcia, a pozostałe ją usuwają.
     */
    async patchTicketStatus(
        id: string,
        input: PatchTicketStatusRequest,
        user: AppUser,
    ): Promise<TicketResponse> {
        await this.ensureUserCanAccessTicket(id, user);

        const status = await this.ensureStatusExists(input.status);
        if (!this.canManageTickets(user) && !status.isTerminal) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do ustawienia tego statusu zgłoszenia.',
            );
        }

        const ticket = await ticketsRepository.updateTicketStatus(id, status);

        return toTicketResponse(ticket);
    }

    /** Trwale usuwa istniejące zgłoszenie, wymagając uprawnienia tickets.manage. */
    async deleteTicket(id: string, user: AppUser): Promise<void> {
        if (!this.canManageTickets(user)) {
            throw new AppError(
                ErrorNames.FORBIDDEN,
                403,
                'Brak uprawnień do usunięcia zgłoszenia.',
            );
        }

        await this.ensureTicketExists(id);
        await ticketsRepository.deleteTicket(id);
    }

    private createTicketId(): string {
        return `ticket_${Date.now()}_${randomBytes(4).toString('hex')}`;
    }

    private canManageTickets(user: AppUser): boolean {
        return user.access.modules.some(
            (access) =>
                access.moduleSlug === modules.tickets &&
                hasRequiredAccessLevel(access.accessLevel, accessLevels.manage),
        );
    }

    private async ensureTicketExists(id: string) {
        const ticket = await ticketsRepository.findTicketById(id);
        if (ticket) return ticket;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Zgłoszenie nie istnieje.',
        );
    }

    private async ensureUserCanAccessTicket(id: string, user: AppUser) {
        const ticket = await this.ensureTicketExists(id);
        if (this.canManageTickets(user) || ticket.createdBy === user.id) return ticket;

        throw new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Brak dostępu do tego zgłoszenia.',
        );
    }

    private async ensureDefaultStatusExists() {
        const status = await ticketsRepository.findDefaultStatus();
        if (status) return status;

        return this.ensureStatusExists(ticketStatusCodes.new);
    }

    private async ensureStatusExists(code: string) {
        const status = await ticketsRepository.findStatusByCode(code);
        if (status) return status;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Status zgłoszenia nie istnieje.',
        );
    }

    private async ensureDepartmentExists(id: number): Promise<void> {
        const exists = await ticketsRepository.departmentExists(id);
        if (exists) return;

        throw new AppError(
            ErrorNames.BAD_REQUEST,
            400,
            'Dział nie istnieje.',
        );
    }
}
