import { socketClient } from '../../../sockets/socketClientInstance.js';

const projectSocketPages = [
    'projects',
    'admin-projects',
    'tickets-widget',
    'global-widget',
];

export function broadcastProjectCreated(projectId: string, createdBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_created', { projectId, createdBy });
}

export function broadcastProjectUpdated(projectId: string, updatedBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_updated', { projectId, updatedBy });
}

export function broadcastProjectDeleted(projectId: string, deletedBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_deleted', { projectId, deletedBy });
}

export function broadcastProjectComment(projectId: string, userId: number, commentId: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_comment', { projectId, userId, commentId });
}

export function broadcastProjectAssigned(projectId: string, assigneeId: number, assignedBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_assigned', { projectId, assigneeId, assignedBy });
}
