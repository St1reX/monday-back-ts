import soap from 'soap';
import { env } from '../../../../config/env.js';
import {
    createIntegrationExceptionError,
    integrationProviders,
} from '../../../../errors/integrations.error.js';
import { AppError, ErrorNames } from '../../../../errors/errors.js';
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
            const parcelId = await this.insertPreparingBox({
                ...this.createPreparingBoxRequest(input),
                session: sessionId,
            });
            const labelBase64 = await this.getConsignLabel(sessionId, parcelId);

            return {
                shipmentId: String(parcelId),
                trackingNumber: String(parcelId),
                labelBase64,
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

    async getConsignLabel(sessionId: string, parcelId: string | number): Promise<string> {
        const client = await this.getClient();
        const [response] = await client.adePreparingBox_GetConsignLabelsAsync({
            session: sessionId,
            id: parcelId,
            mode: 'roll_160x100_vertical_pdf',
        });
        const labelBase64 = response.return?.labels;

        if (!labelBase64) {
            throw new AppError(ErrorNames.INTERNAL_SERVER_ERROR, 502, 'GLS nie zwrócił etykiety.');
        }

        return labelBase64;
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
