import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorNames } from '../../../errors/errors.js';
import { getApiKeyFromRequest } from '../../../shared/utils/http/getApiKeyFromRequest.js';
import { PrintJobsRepository } from '../repository/printJobs.repository.js';

const printJobsRepository = new PrintJobsRepository();

export async function requirePrintClientApiKey(
    req: Request,
    _res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const apiKey = getApiKeyFromRequest(req);
        const printClient = apiKey ? await printJobsRepository.findClientByApiKey(apiKey) : null;

        if (!printClient) {
            throw new AppError(
                ErrorNames.UNAUTHORIZED,
                401,
                'Nieprawidłowy klucz API.',
            );
        }

        req.printClient = printClient;
        next();
    } catch (error) {
        next(error);
    }
}
