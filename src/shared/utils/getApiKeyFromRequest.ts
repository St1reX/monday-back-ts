import type { Request } from 'express';

export function getApiKeyFromRequest(req: Request): string | null {
    const authorization = String(req.headers.authorization || '');

    if (authorization.startsWith('Bearer ')) {
        return authorization.slice(7).trim() || null;
    }

    return String(req.query.apiKey || req.query.api_key || '').trim() || null;
}
