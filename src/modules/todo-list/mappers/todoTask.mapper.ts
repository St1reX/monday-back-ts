import type { TodoTaskWithDetails } from '../repository/todoList.repository.js';
import type { TodoTaskResponse } from '../types/todoList.response.types.js';

export function toTodoTaskResponse(task: TodoTaskWithDetails): TodoTaskResponse {
    return {
        id: task.id,
        text: task.text,
        priority: task.priority,
        isDone: task.isDone,
        isArchived: task.isArchived,
        createdBy: task.createdBy,
        creatorName: task.creator.username,
        assignees: task.assignees.map((assignee) => ({
            id: assignee.userId,
            username: assignee.user.username,
            avatar: assignee.user.avatar,
        })),
        createdAt: task.createdAt.toISOString(),
        departments: task.departments.map((assignment) => assignment.department),
        updatedAt: task.updatedAt.toISOString(),
    };
}
