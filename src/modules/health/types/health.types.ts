export type ComponentStatus = 'ok' | 'error';

export type HealthResponse = {
    status: ComponentStatus;
};

export type ReadinessResponse = HealthResponse & {
    components: {
        database: ComponentStatus;
        redis: ComponentStatus;
    };
};
