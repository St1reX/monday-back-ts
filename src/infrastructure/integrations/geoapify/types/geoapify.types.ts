export type GeoapifyAddress = {
    street?: string | null;
    buildingNumber?: string | null;
    city?: string | null;
    postalCode?: string | null;
    countryCode?: string | null;
    country?: string | null;
};

export type CompleteGeoapifyAddress = GeoapifyAddress & {
    street: string;
    buildingNumber: string;
    city: string;
    postalCode: string;
};

export type GeoapifyGeocodingResponse = {
    results?: Array<{
        lat?: number;
        lon?: number;
    }>;
};

export type GeocodedCoordinates = {
    latitude?: number;
    longitude?: number;
};
