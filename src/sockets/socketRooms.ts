/**
 * Normalizes dynamic room parts so the same page/tab always maps to one room.
 */
export function normalizeRoomValue(value: string | null | undefined): string {
    return String(value || '')
        .trim()
        .toLowerCase();
}

/**
 * Room for everyone currently connected to a page.
 */
export function pageRoom(page: string): string {
    return `presence:page:${normalizeRoomValue(page)}`;
}

/**
 * Room for everyone currently connected to a tab name, regardless of page.
 */
export function tabRoom(tab: string): string {
    return `presence:tab:${normalizeRoomValue(tab)}`;
}

/**
 * Room for users viewing a concrete page and tab pair.
 */
export function viewRoom(page: string, tab: string): string {
    return `presence:view:${normalizeRoomValue(page)}:${normalizeRoomValue(tab)}`;
}

/**
 * Room joined by every socket owned by one authenticated user.
 */
export function userRoom(userId: number): string {
    return `user:${userId}`;
}

/**
 * Builds the legacy-compatible department page key, for example `progi-orders-menu`.
 */
export function departmentPage(department: string, page: string): string {
    return `${normalizeRoomValue(department)}-${normalizeRoomValue(page)}`;
}

/**
 * Returns all presence rooms a socket should join for a page/tab view.
 */
export function presenceRooms(page: string, tab: string): string[] {
    return [pageRoom(page), tabRoom(tab), viewRoom(page, tab)];
}
