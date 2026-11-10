import { z } from 'zod';

export const databaseIdSchema = z.number().int().positive().max(2_147_483_647);
export const queryDatabaseIdSchema = z.coerce.number().int().positive().max(2_147_483_647);
