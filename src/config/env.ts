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
    BASELINKER_RETAIL_TOKEN: z.string().trim().optional(),
    OPTIMA_BRIDGE_API_URL: z.string().url().optional(),
    OPTIMA_BRIDGE_API_TOKEN: z.string().trim().min(1).optional(),
    OPTIMA_BRIDGE_WAREHOUSE_CODE: z.string().trim().min(1).optional(),
    GLS_WSDL: z.string().min(1).optional(),
    GLS_LOGIN: z.string().min(1).optional(),
    GLS_PASSWORD: z.string().min(1).optional(),
    GLS_MAX_WEIGHT_KG_PL: z.coerce.number().positive().default(30.5),
    GLS_MAX_WEIGHT_KG_INTERNATIONAL: z.coerce.number().positive().default(40),
    INPOST_API_URL: z.string().url().optional(),
    INPOST_TOKEN: z.string().min(1).optional(),
    INPOST_ORGANIZATION_ID: z.string().min(1).optional(),
    INPOST_SERVICE: z.string().min(1).default('inpost_courier_standard'),
    INPOST_MAX_WEIGHT_KG_PL: z.coerce.number().positive().default(30),
    INPOST_MAX_WEIGHT_KG_INTERNATIONAL: z.coerce.number().positive().default(25),
    INPOST_LABEL_RETRY_ATTEMPTS: z.coerce.number().int().positive().default(5),
    INPOST_LABEL_RETRY_DELAY_MS: z.coerce.number().int().positive().default(1000),
    GEOAPIFY_API_KEY: z.string().min(1),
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
