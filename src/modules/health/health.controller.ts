import type { NextFunction, Request, Response } from 'express';
import { getLiveStatus, getReadinessStatus } from './health.service.js';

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
