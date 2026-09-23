export type LocationResponse = {
    id: number;
    slug: string;
    name: string;
    shortcut: string | null;
    street: string | null;
    buildingNumber: string | null;
    city: string | null;
    postalCode: string | null;
    countryCode: string;
    latitude: number | null;
    longitude: number | null;
    active: boolean;
    createdAt: string;
    updatedAt: string;
};

export type DeleteLocationResponse = {
    message: string;
};
