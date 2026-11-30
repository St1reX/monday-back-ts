const warsawFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

function localMinute(date: Date): string {
    const parts = Object.fromEntries(warsawFormatter.formatToParts(date).map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function getDriverTriggerSlot(
    trigger: {
        scheduleDays: number[];
        scheduleTimes: string[];
        scheduleChangedAt: Date;
        lastScheduledSlot: string | null;
    },
    now: Date,
    startedAt: Date,
): string | null {
    const slot = localMinute(now);
    // Only the current minute is eligible. Missed hours are never caught up after downtime or config edits.
    if (
        slot <= localMinute(startedAt) ||
        slot <= localMinute(trigger.scheduleChangedAt) ||
        (trigger.lastScheduledSlot !== null && slot <= trigger.lastScheduledSlot)
    )
        return null;
    const day = new Date(slot.slice(0, 10) + 'T12:00:00Z').getUTCDay() || 7;
    return trigger.scheduleDays.includes(day) && trigger.scheduleTimes.includes(slot.slice(11)) ? slot : null;
}
