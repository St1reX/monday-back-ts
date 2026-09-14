import { socketClient } from '../../../sockets/socketClientInstance.js';
import { projectSocketPages } from './projectSocketPages.js';

export function broadcastProjectCreated(projectId: string, createdBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_project_created', { projectId, createdBy });
}

export function broadcastProjectUpdated(projectId: string, updatedBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_project_updated', { projectId, updatedBy });
}

export function broadcastProjectDeleted(projectId: string, deletedBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_project_deleted', { projectId, deletedBy });
}

export function broadcastProjectComment(projectId: string, userId: number, commentId: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_project_comment_added', { projectId, userId, commentId });
}

export function broadcastProjectAssigned(projectId: string, assigneeId: number, assignedBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_project_assignee_assigned', { projectId, assigneeId, assignedBy });
}
