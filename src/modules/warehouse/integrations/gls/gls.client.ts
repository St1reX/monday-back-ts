import soap from 'soap';
import { env } from '../../../../config/env.js';
import { AppError, ErrorNames } from '../../../../errors/errors.js';
import type {
    GlsLoginResponse,
    GlsSoapClient,
} from './types/gls.types.js';

export class GlsClient {
    readonly wsdl = env.GLS_WSDL;
    readonly login = env.GLS_LOGIN;
    readonly password = env.GLS_PASSWORD;

    private soapClient: GlsSoapClient | null = null;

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

    async insertPreparingBox(requestData: Record<string, unknown>): Promise<string | number> {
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
}
