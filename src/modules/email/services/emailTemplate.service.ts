import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';
import type { DepartmentOrderReadyTemplateData } from '../types/email.types.js';

const templatesDirectory = fileURLToPath(new URL('../templates/', import.meta.url));
export class EmailTemplateService {
    private readonly compiledTemplates = new Map<string, Handlebars.TemplateDelegate>();
    private partialsInitialized: Promise<void> | null = null;

    /** Zwraca HTML wiadomości o gotowości działu, inicjalizując wspólne fragmenty i korzystając z cache skompilowanego szablonu. */
    async renderDepartmentOrderReady(data: DepartmentOrderReadyTemplateData): Promise<string> {
        await this.initializePartials();
        const template = await this.getTemplate('department-order-ready');
        return template(data);
    }

    /** Współdzieli jedną próbę rejestracji nagłówka i stopki w instancji, również między równoległymi wywołaniami. */
    private async initializePartials(): Promise<void> {
        this.partialsInitialized ??= Promise.all([
            this.registerPartial('email-header'),
            this.registerPartial('email-footer'),
        ]).then(() => undefined);

        await this.partialsInitialized;
    }

    private async registerPartial(partialName: string): Promise<void> {
        const source = await readFile(path.join(templatesDirectory, 'partials', `${partialName}.hbs`), 'utf8');
        Handlebars.registerPartial(partialName, source);
    }

    /** Odczytuje i kompiluje szablon Handlebars z escapowaniem HTML; gotowy szablon zachowuje w cache instancji. */
    private async getTemplate(templateName: string): Promise<Handlebars.TemplateDelegate> {
        const cachedTemplate = this.compiledTemplates.get(templateName);
        if (cachedTemplate) return cachedTemplate;

        const templatePath = path.join(templatesDirectory, `${templateName}.hbs`);
        const source = await readFile(templatePath, 'utf8');
        const compiledTemplate = Handlebars.compile(source, { noEscape: false });
        this.compiledTemplates.set(templateName, compiledTemplate);
        return compiledTemplate;
    }
}
