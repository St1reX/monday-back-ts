import soap from 'soap';
import { env } from '../../../config/env.js';
import {
    createIntegrationExceptionError,
    integrationProviders,
} from '../../../errors/integrations.error.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type {
    GlsLoginResponse,
    GlsShipmentInput,
    GlsShipmentResult,
    GlsSoapClient,
} from './types/gls.types.js';

export class GlsClient {
    readonly wsdl = env.GLS_WSDL;
    readonly login = env.GLS_LOGIN;
    readonly password = env.GLS_PASSWORD;

    private soapClient: GlsSoapClient | null = null;

    async createShipment(input: GlsShipmentInput): Promise<GlsShipmentResult> {
        try {
            return await this.createShipmentInGls(input);
        } catch (error) {
            throw createIntegrationExceptionError({
                provider: integrationProviders.gls,
                error,
                fallbackMessage: 'GLS nie utworzył przesyłki.',
            });
        }
    }

    private async createShipmentInGls(input: GlsShipmentInput): Promise<GlsShipmentResult> {
        const sessionId = await this.loginUser();

        try {
            const shipmentId = await this.insertPreparingBox({
                ...this.createPreparingBoxRequest(input),
                session: sessionId,
            });
            const label = await this.getConsignLabel(sessionId, shipmentId);

            return {
                shipmentId: String(shipmentId),
                ...label,
            };
        } finally {
            await this.logoutUser(sessionId);
        }
    }

    async loginUser(): Promise<string> {
        const client = await this.getClient();
        const [response] = await client.adeLoginAsync({
            user_name: this.login!,
            user_password: this.password!,
        }) as [GlsLoginResponse];
        const session = response.return?.session;

        if (!session) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'GLS nie zwrócił sesji.');
        }

        return session;
    }

    private async insertPreparingBox(requestData: Record<string, unknown>): Promise<string | number> {
        const client = await this.getClient();
        const [response] = await client.adePreparingBox_InsertAsync(requestData);
        const parcelId = response.return?.id;

        if (!parcelId) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'GLS nie zwrócił ID paczki.');
        }

        return parcelId;
    }

    private async getConsignLabel(
        sessionId: string,
        shipmentId: string | number,
    ): Promise<Pick<GlsShipmentResult, 'trackingNumber' | 'labelBase64'>> {
        const client = await this.getClient();
        const [response] = await client.adePreparingBox_GetConsignLabelsExtAsync({
            session: sessionId,
            id: shipmentId,
            mode: 'roll_160x100_vertical_pdf',
        });
        const items = response.return?.items;
        const labels = Array.isArray(items) ? items : items ? [items] : [];
        const label = labels[0];

        if (!label?.file) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'GLS nie zwrócił etykiety.');
        }

        if (labels.length !== 1 || !label.number?.trim()) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'GLS nie zwrócił jednoznacznego numeru paczki.');
        }

        return {
            trackingNumber: label.number.trim(),
            labelBase64: label.file,
        };
    }

    async getSenderAddressDictionary(sessionId: string): Promise<unknown[]> {
        const client = await this.getClient();
        const [response] = await client.adeSendAddr_GetDictionaryAsync({
            session: sessionId,
        });

        return response.return || [];
    }

    async logoutUser(sessionId: string): Promise<void> {
        const client = await this.getClient();

        await client.adeLogoutAsync({ session: sessionId });
    }

    private async getClient(): Promise<GlsSoapClient> {
        this.ensureConfig();

        if (!this.soapClient) {
            this.soapClient = await soap.createClientAsync(this.wsdl!) as unknown as GlsSoapClient;
        }

        return this.soapClient;
    }

    private ensureConfig(): void {
        if (!this.wsdl) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje GLS_WSDL.');
        }

        if (!this.login) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje GLS_LOGIN.');
        }

        if (!this.password) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 503, 'Brakuje GLS_PASSWORD.');
        }
    }

    private createPreparingBoxRequest(input: GlsShipmentInput): Record<string, unknown> {
        const { receiver, reference, weightKg } = input;
        const requiredAddressFields = [
            receiver.name,
            receiver.street,
            receiver.buildingNumber,
            receiver.city,
            receiver.postalCode,
            receiver.country,
        ];

        if (requiredAddressFields.some((value) => !value?.trim())) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Kontrahent nie ma kompletnych danych adresowych dla GLS.');
        }

        if (!Number.isFinite(weightKg) || weightKg <= 0) {
            throw new AppError(ErrorNames.CONFLICT, 409, 'Paczka musi mieć dodatnią wagę przed wygenerowaniem etykiety GLS.');
        }

        const phone = receiver.phone?.trim();
        const email = receiver.email?.trim();

        return {
            consign_prep_data: {
                rname1: receiver.name.trim(),
                rcountry: receiver.country!.trim().toUpperCase(),
                rzipcode: receiver.postalCode!.trim(),
                rcity: receiver.city!.trim(),
                rstreet: `${receiver.street!.trim()} ${receiver.buildingNumber!.trim()}`,
                ...(phone ? { rphone: phone.slice(0, 20) } : {}),
                ...(email ? { rcontact: email.slice(0, 80) } : {}),
                references: reference,
                quantity: 1,
                weight: Math.min(weightKg, 30),
            },
        };
    }
}
