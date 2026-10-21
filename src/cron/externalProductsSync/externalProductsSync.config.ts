import 'dotenv/config';
import { z } from 'zod';

const externalProductsSyncConfigSchema = z.object({
    enabled: z.boolean(),
    hour: z.number().int().min(0).max(23),
    runOnStartup: z.boolean(),
});

const externalProductsCatalogMySqlConfigSchema = z.object({
    url: z.string().url().optional(),
    host: z.string().min(1).optional(),
    port: z.string().optional(),
    database: z.string().min(1).optional(),
    username: z.string().min(1).optional(),
    password: z.string().optional(),
    charset: z.string().min(1).optional(),
    connectTimeoutMs: z.string().optional(),
    ssl: z.string().optional(),
});

export const externalProductsSyncConfig = externalProductsSyncConfigSchema.parse({
    enabled: true,
    hour: 1,
    runOnStartup: true,
});

export const externalProductsCatalogMySqlConfig = externalProductsCatalogMySqlConfigSchema.parse({
    url: process.env.EXTERNAL_PRODUCTS_CATALOG_MYSQL_URL,
    host: process.env.EXTERNAL_PRODUCTS_CATALOG_MYSQL_HOST,
    port: process.env.EXTERNAL_PRODUCTS_CATALOG_MYSQL_PORT,
    database: process.env.EXTERNAL_PRODUCTS_CATALOG_MYSQL_DATABASE,
    username: process.env.EXTERNAL_PRODUCTS_CATALOG_MYSQL_USERNAME,
    password: process.env.EXTERNAL_PRODUCTS_CATALOG_MYSQL_PASSWORD,
    charset: process.env.EXTERNAL_PRODUCTS_CATALOG_MYSQL_CHARSET,
    connectTimeoutMs: process.env.EXTERNAL_PRODUCTS_CATALOG_MYSQL_CONNECT_TIMEOUT_MS,
    ssl: process.env.EXTERNAL_PRODUCTS_CATALOG_MYSQL_SSL,
});
