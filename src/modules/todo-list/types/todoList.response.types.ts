export type TodoUserResponse = {
    id: number;
    username: string;
    avatar: string | null;
};

export type TodoTaskResponse = {
    id: string;
    text: string;
    priority: number;
    isDone: boolean;
    isArchived: boolean;
    createdBy: number;
    creatorName: string;
    assignees: TodoUserResponse[];
    createdAt: string;
    updatedAt: string;
};

export type TodoTaskActionResponse = { message: string };
