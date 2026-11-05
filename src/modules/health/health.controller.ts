import type { NextFunction, Request, Response } from 'express';
import { getHealthStatus, getLiveStatus, getReadinessStatus } from './health.service.js';
import type { HealthStatusResponse } from './types/health.response.types.js';

export async function getStatus(_req: Request, res: Response<HealthStatusResponse>, next: NextFunction) {
    try {
        const health = await getHealthStatus();
        res.setHeader('Cache-Control', 'no-store');
        res.json(health);
    } catch (error) {
        next(error);
    }
}

export function getLive(_req: Request, res: Response) {
    res.status(200).json(getLiveStatus());
}

export async function getReady(_req: Request, res: Response, next: NextFunction) {
    try {
        const readiness = await getReadinessStatus();

        res.status(readiness.status === 'ok' ? 200 : 500).json(readiness);
    } catch (error) {
        next(error);
    }
}
