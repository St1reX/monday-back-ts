import { env } from '../../../config/env.js';
import {
    createIntegrationResponseError,
    integrationProviders,
    readIntegrationJsonResponse,
} from '../../../errors/integrations.error.js';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import type {
    CompleteGeoapifyAddress,
    GeoapifyAddress,
    GeoapifyGeocodingResponse,
    GeocodedCoordinates,
} from './types/geoapify.types.js';

export class GeoapifyClient {
    async geocodeNewAddress(address: GeoapifyAddress): Promise<GeocodedCoordinates> {
        if (!this.hasCompleteAddress(address)) return {};

        return this.geocodeAddress(address);
    }

    async geocodeUpdatedAddress(
        currentAddress: GeoapifyAddress,
        updatedAddress: GeoapifyAddress,
    ): Promise<GeocodedCoordinates> {
        if (this.hasSameAddress(currentAddress, updatedAddress)) return {};

        return this.geocodeNewAddress(updatedAddress);
    }

    private async geocodeAddress(address: CompleteGeoapifyAddress): Promise<GeocodedCoordinates> {
        const countryCode = address.countryCode || address.country || 'PL';
        const searchAddress = [
            `${address.street} ${address.buildingNumber}`,
            `${address.postalCode} ${address.city}`,
            countryCode,
        ].join(', ');
        const params = new URLSearchParams({
            text: searchAddress,
            filter: `countrycode:${countryCode.toLowerCase()}`,
            limit: '1',
            format: 'json',
            apiKey: env.GEOAPIFY_API_KEY,
        });
        const response = await fetch(`https://api.geoapify.com/v1/geocode/search?${params}`);
        const payload = await readIntegrationJsonResponse(response) as GeoapifyGeocodingResponse | null;

        if (!response.ok) {
            throw createIntegrationResponseError({
                provider: integrationProviders.geoapify,
                providerStatus: response.status,
                payload,
                fallbackMessage: 'Geoapify nie odnalazł adresu.',
            });
        }

        const latitude = payload?.results?.[0]?.lat;
        const longitude = payload?.results?.[0]?.lon;
        if (typeof latitude !== 'number' || !Number.isFinite(latitude)
            || typeof longitude !== 'number' || !Number.isFinite(longitude)) {
            throw new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nie udało się ustalić współrzędnych dla podanego adresu.',
            );
        }

        return { latitude, longitude };
    }

    private hasCompleteAddress(address: GeoapifyAddress): address is CompleteGeoapifyAddress {
        return Boolean(
            address.street && address.buildingNumber && address.city && address.postalCode,
        );
    }

    private hasSameAddress(first: GeoapifyAddress, second: GeoapifyAddress): boolean {
        return (
            first.street === second.street
            && first.buildingNumber === second.buildingNumber
            && first.city === second.city
            && first.postalCode === second.postalCode
            && first.countryCode === second.countryCode
            && first.country === second.country
        );
    }
}
