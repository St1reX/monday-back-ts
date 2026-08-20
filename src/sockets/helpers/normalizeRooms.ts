/**
 * Accepts one room or many rooms and returns a unique list without empty values.
 */
export function normalizeRooms(rooms: string | string[]): string[] {
    return [...new Set((Array.isArray(rooms) ? rooms : [rooms]).filter(Boolean))];
}
