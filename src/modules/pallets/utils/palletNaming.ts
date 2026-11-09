export function getNextPalletName(prefix: string, existingNames: string[]): string {
    const normalizedPrefix = prefix.trim().toUpperCase();
    const namePattern = new RegExp(`^${escapeRegExp(normalizedPrefix)}(\\d+)$`, 'i');
    const largestNumber = existingNames.reduce((largest, name) => {
        const match = namePattern.exec(name);
        return match?.[1] ? Math.max(largest, Number.parseInt(match[1], 10)) : largest;
    }, 0);

    return `${normalizedPrefix}${String(largestNumber + 1).padStart(2, '0')}`;
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
