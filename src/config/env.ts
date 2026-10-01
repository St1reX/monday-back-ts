import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    BULLMQ_REDIS_URL: z.string().min(1),
    SESSION_SECRET: z.string().min(1),
    COOKIE_DOMAIN: z.string().min(1),
    PROD_API_URL: z.string().url(),
    PROD_API_PORT: z.coerce.number().int().positive().max(65535),
    DEV_API_URL: z.string().url(),
    DEV_API_PORT: z.coerce.number().int().positive().max(65535),
    PROD_FRONTEND_URL: z.string().url().optional(),
    DEV_FRONTEND_URL: z.string().url().optional(),
    SMTP_HOST: z.string().min(1),
    SMTP_PORT: z.coerce.number().int().positive().max(65535),
    SMTP_LOGIN: z.string().min(1),
    SMTP_PASSWORD: z.string().min(1),
    SMTP_FROM_ADDRESS: z.email(),
    NOTIFICATION_EMAILS_RECIPIENTS: z.string().transform((value) => value
        .split(/[;,]/)
        .map((recipient) => recipient.trim())
        .filter(Boolean),
    ).pipe(z.array(z.email()).min(1)),
    UPLOADS_ROOT_PATH: z.string().min(1).default('public/uploads'),
    BASELINKER_API_URL: z.string().url().default('https://api.baselinker.com/connector.php'),
    BASELINKER_API_TOKEN: z.string().min(1).optional(),
    BASELINKER_INVENTORY_ID: z.coerce.number().int().positive().optional(),
    GLS_WSDL: z.string().min(1).optional(),
    GLS_LOGIN: z.string().min(1).optional(),
    GLS_PASSWORD: z.string().min(1).optional(),
    INPOST_API_URL: z.string().url().optional(),
    INPOST_TOKEN: z.string().min(1).optional(),
    INPOST_ORGANIZATION_ID: z.string().min(1).optional(),
    INPOST_SERVICE: z.string().min(1).default('inpost_courier_standard'),
    INPOST_LABEL_RETRY_ATTEMPTS: z.coerce.number().int().positive().default(5),
    INPOST_LABEL_RETRY_DELAY_MS: z.coerce.number().int().positive().default(1000),
    GEOAPIFY_API_KEY: z.string().min(1),
    EXTERNAL_PRODUCTS_SYNC_ENABLED: z.string().optional(),
    EXTERNAL_PRODUCTS_SYNC_HOUR: z.string().optional(),
    EXTERNAL_PRODUCTS_SYNC_ON_STARTUP: z.string().optional(),
    EXTERNAL_PRODUCTS_MYSQL_URL: z.string().url().optional(),
    EXTERNAL_PRODUCTS_MYSQL_HOST: z.string().min(1).optional(),
    EXTERNAL_PRODUCTS_MYSQL_PORT: z.string().optional(),
    EXTERNAL_PRODUCTS_MYSQL_DATABASE: z.string().min(1).optional(),
    EXTERNAL_PRODUCTS_MYSQL_USER: z.string().min(1).optional(),
    EXTERNAL_PRODUCTS_MYSQL_PASSWORD: z.string().optional(),
    EXTERNAL_PRODUCTS_MYSQL_CHARSET: z.string().min(1).optional(),
    EXTERNAL_PRODUCTS_MYSQL_CONNECT_TIMEOUT_MS: z.string().optional(),
    EXTERNAL_PRODUCTS_MYSQL_SSL: z.string().optional(),
    DEPARTMENT_ORDERS_COMPLETION_CRON_ENABLED: z.string().optional(),
    DEPARTMENT_ORDERS_COMPLETION_CRON_HOUR: z.string().optional(),
    DEPARTMENT_ORDERS_COMPLETION_CRON_ON_STARTUP: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
    throw new Error(`Invalid environment variables: ${parsedEnv.error.message}`);
}

export const env = parsedEnv.data;

export const isProduction = env.NODE_ENV === 'production';
export const isDevelopment = env.NODE_ENV === 'development';
export const apiUrl = isProduction ? env.PROD_API_URL : env.DEV_API_URL;
export const apiPort = isProduction ? env.PROD_API_PORT : env.DEV_API_PORT;
export const frontendUrl = isProduction ? env.PROD_FRONTEND_URL : env.DEV_FRONTEND_URL;
