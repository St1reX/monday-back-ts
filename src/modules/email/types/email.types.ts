export type EmailRecipient = string | string[];

export type SystemMessageTemplateData = {
    title: string;
    messageLines: string[];
    actionLabel?: string;
    actionUrl?: string;
};

export type SendSystemMessageEmailInput = {
    to: EmailRecipient;
    title: string;
    message: string;
    action?: {
        label: string;
        url: string;
    };
};
