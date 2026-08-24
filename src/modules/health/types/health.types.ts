import type { componentStatuses } from '../constants/health.const.js';

export type ComponentStatus = typeof componentStatuses[keyof typeof componentStatuses];

export type HealthResponse = {
    status: ComponentStatus;
};

export type ReadinessResponse = HealthResponse & {
    components: {
        database: ComponentStatus;
        redis: ComponentStatus;
    };
};
