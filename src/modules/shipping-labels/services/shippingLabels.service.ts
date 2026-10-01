import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { deleteUploadFileByPublicPath, getUploadDirectory, toUploadPublicPath } from '../../../config/multer.js';
import { GlsClient } from '../../../infrastructure/integrations/gls/gls.client.js';
import { PrintJobsService } from '../../print-jobs/services/printJobs.service.js';
import type { PrintJobResponse } from '../../print-jobs/types/responses/printJobs.response.types.js';
import type { CreateShippingLabelRequest } from '../types/requests/shippingLabels.request.types.js';

const glsClient = new GlsClient();
const printJobsService = new PrintJobsService();

export class ShippingLabelsService {
    async createLabel(input: CreateShippingLabelRequest): Promise<PrintJobResponse> {
        const labelBase64 = await this.createGlsLabel(input);
        const labelPath = await this.saveLabel(labelBase64);

        try {
            return await printJobsService.createJob({
                printClientId: input.printClientId,
                productName: `Etykieta GLS - ${input.recipient.name}`,
                filePath: labelPath,
                isColor: false,
                printSize: 'medium',
            });
        } catch (error) {
            await deleteUploadFileByPublicPath(labelPath);
            throw error;
        }
    }

    private async createGlsLabel(input: CreateShippingLabelRequest): Promise<string> {
        const shipment = await glsClient.createShipment({
            receiver: {
                name: input.recipient.name,
                email: input.recipient.email || null,
                phone: input.recipient.phone,
                street: input.recipient.street,
                buildingNumber: input.recipient.buildingNumber,
                city: input.recipient.city,
                postalCode: input.recipient.postalCode,
                country: input.recipient.countryCode,
            },
            reference: input.reference,
            weightKg: input.weightKg,
        });

        return shipment.labelBase64;
    }

    private async saveLabel(labelBase64: string): Promise<string> {
        const labelDirectory = getUploadDirectory('shipping-labels', 'gls');
        const labelPath = path.join(labelDirectory, `${Date.now()}-${randomUUID()}.pdf`);

        await fs.mkdir(labelDirectory, { recursive: true });
        await fs.writeFile(labelPath, Buffer.from(labelBase64, 'base64'));

        return toUploadPublicPath(labelPath);
    }
}
