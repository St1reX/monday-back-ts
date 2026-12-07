import nodemailer from 'nodemailer';
import { fileURLToPath } from 'node:url';
import { env } from '../../../config/env.js';
import { appLogger } from '../../../config/logger/appLogger.js';
import type { DepartmentOrderReadyEmailInput } from '../types/email.types.js';
import { EmailTemplateService } from './emailTemplate.service.js';

const emailTemplateService = new EmailTemplateService();
const logoPath = fileURLToPath(new URL('../assets/monday-logo.svg', import.meta.url));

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

    /**
     * Renderuje i wysyła przez SMTP wiadomość o gotowości działu w wersji HTML i tekstowej, z osadzonym logo.
     * Loguje wynik wysyłki i odrzuconych odbiorców; błędy renderowania lub wysyłki przekazuje wywołującemu.
     */
    async sendDepartmentOrderReady(input: DepartmentOrderReadyEmailInput): Promise<void> {
        const { to, ...templateData } = input;
        const html = await emailTemplateService.renderDepartmentOrderReady(templateData);
        const info = await this.transporter.sendMail({
            from: env.SMTP_FROM_ADDRESS,
            to,
            subject: `Gotowość działu ${input.departmentName} — zamówienie ${input.departmentOrderNumber}`,
            html,
            text: [
                `Dział ${input.departmentName} ukończył podzamówienie ${input.departmentOrderNumber} i przekazał je do magazynu.`,
                '',
                `Zamówienie magazynowe: ${input.warehouseOrderNumber}`,
                '',
                'Otwórz zamówienie w magazynie:',
                input.warehouseOrderUrl,
            ].join('\n'),
            attachments: [{
                filename: 'monday-logo.svg',
                path: logoPath,
                cid: 'monday-logo',
                contentType: 'image/svg+xml',
            }],
        });

        appLogger.info({
            message: 'Email sent.',
            template: 'department-order-ready',
            messageId: info.messageId,
            recipients: info.accepted,
            rejectedRecipients: info.rejected,
        });
    }

}
