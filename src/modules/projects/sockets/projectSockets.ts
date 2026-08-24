import { socketClient } from '../../../sockets/socketClientInstance.js';

const projectSocketPages = [
    'projects',
    'admin-projects',
    'tickets-widget',
    'global-widget',
];

export function broadcastProjectTaskCreated(taskId: string, createdBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_task_created', { taskId, createdBy });
}

export function broadcastProjectTaskUpdated(taskId: string, updatedBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_task_updated', { taskId, updatedBy });
}

export function broadcastProjectTaskDeleted(taskId: string, deletedBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_task_deleted', { taskId, deletedBy });
}

export function broadcastProjectTaskComment(taskId: string, userId: number, commentId: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_task_comment', { taskId, userId, commentId });
}

export function broadcastProjectTaskAssigned(taskId: string, assigneeId: number, assignedBy: number): void {
    socketClient?.broadcastToPages(projectSocketPages, 'projects_task_assigned', { taskId, assigneeId, assignedBy });
}
