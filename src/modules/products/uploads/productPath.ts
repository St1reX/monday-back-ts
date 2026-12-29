export function sanitizeSegment(value: string): string {
    return value.trim().replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_').replace(/^\.+/, '').slice(0, 120) || 'unknown';
}
