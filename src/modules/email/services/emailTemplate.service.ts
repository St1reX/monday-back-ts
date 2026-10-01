import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';
import type { SystemMessageTemplateData } from '../types/email.types.js';

const templatesDirectory = fileURLToPath(new URL('../templates/', import.meta.url));
const templateNames = ['subject', 'html', 'text'] as const;

type TemplateName = typeof templateNames[number];

export type RenderedEmail = {
    subject: string;
    html: string;
    text: string;
};

export class EmailTemplateService {
    private readonly compiledTemplates = new Map<string, Handlebars.TemplateDelegate>();

    async renderSystemMessage(data: SystemMessageTemplateData): Promise<RenderedEmail> {
        const [subject, html, text] = await Promise.all([
            this.renderTemplate('system-message', 'subject', data),
            this.renderTemplate('system-message', 'html', data),
            this.renderTemplate('system-message', 'text', data),
        ]);

        return { subject, html, text };
    }

    private async renderTemplate(templateDirectory: string, templateName: TemplateName, data: SystemMessageTemplateData): Promise<string> {
        const template = await this.getTemplate(templateDirectory, templateName);
        return template(data);
    }

    private async getTemplate(templateDirectory: string, templateName: TemplateName): Promise<Handlebars.TemplateDelegate> {
        const templatePath = path.join(templatesDirectory, templateDirectory, `${templateName}.hbs`);
        const cacheKey = `${templateDirectory}/${templateName}`;
        const cachedTemplate = this.compiledTemplates.get(cacheKey);
        if (cachedTemplate) return cachedTemplate;

        const source = await readFile(templatePath, 'utf8');
        const compiledTemplate = Handlebars.compile(source, { noEscape: false });
        this.compiledTemplates.set(cacheKey, compiledTemplate);
        return compiledTemplate;
    }
}
