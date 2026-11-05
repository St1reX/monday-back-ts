import type { ComponentStatus, ReadinessResponse } from './health.types.js';

export type HealthStatusResponse = {
    status: ComponentStatus;
    components: ReadinessResponse['components'] & {
        socketIo: ComponentStatus;
    };
    uptimeSeconds: number;
    checkedAt: string;
};
