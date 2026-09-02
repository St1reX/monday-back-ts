export const notificationTypes = {
    info: 'info',
    success: 'success',
    warning: 'warning',
    error: 'error',
} as const;

export const notificationTypeValues = [
    notificationTypes.info,
    notificationTypes.success,
    notificationTypes.warning,
    notificationTypes.error,
] as const;

export type NotificationTypeValue = typeof notificationTypes[keyof typeof notificationTypes];
