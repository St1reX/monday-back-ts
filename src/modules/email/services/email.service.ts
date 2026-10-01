import nodemailer from 'nodemailer';
import { env } from '../../../config/env.js';
import { appLogger } from '../../../config/logger/appLogger.js';
import type { SendSystemMessageEmailInput, SystemMessageTemplateData } from '../types/email.types.js';
import { EmailTemplateService } from './emailTemplate.service.js';

const emailTemplateService = new EmailTemplateService();

export class EmailService {
    private readonly transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: {
            user: env.SMTP_LOGIN,
            pass: env.SMTP_PASSWORD,
        },
    });

    async sendSystemMessage(input: SendSystemMessageEmailInput): Promise<void> {
        const renderedEmail = await emailTemplateService.renderSystemMessage(this.toSystemMessageTemplateData(input));
        const info = await this.transporter.sendMail({
            from: env.SMTP_FROM_ADDRESS,
            to: input.to,
            subject: renderedEmail.subject,
            html: renderedEmail.html,
            text: renderedEmail.text,
        });

        appLogger.info({
            message: 'Email sent.',
            template: 'system-message',
            messageId: info.messageId,
            recipients: info.accepted,
            rejectedRecipients: info.rejected,
        });
    }

    private toSystemMessageTemplateData(input: SendSystemMessageEmailInput): SystemMessageTemplateData {
        return {
            title: input.title,
            messageLines: input.message.split(/\r?\n/).filter(Boolean),
            ...(input.action ? { actionLabel: input.action.label, actionUrl: input.action.url } : {}),
        };
    }
}
