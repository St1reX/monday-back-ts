import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fg from 'fast-glob';
import type { Express } from 'express';
import { appLogger } from '../../../config/logger/appLogger.js';
import { toKebabCase } from '../string/stringUtils.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

type RouteLayer = {
    route?: {
        methods: Record<string, boolean>;
        path: string;
        stack?: RouteLayer[];
    };
    name?: string;
    regexp?: RegExp & {
        fast_slash?: boolean;
        fast_star?: boolean;
    };
    keys?: Array<{ name: string }>;
    handle?: {
        stack?: RouteLayer[];
    };
};

function getRoutePath(file: string, modulesPath: string): string {
    const [moduleName] = path.relative(modulesPath, file).split(path.sep);

    if (!moduleName) {
        throw new Error(`Invalid module route path: ${file}`);
    }

    return toKebabCase(moduleName);
}

function getLayerPath(layer: RouteLayer): string {
    if (!layer.regexp || layer.regexp.fast_slash) return '';

    const keys = [...(layer.keys || [])];
    const routePath = layer.regexp.source
        .replace(/^\^\\\//, '/')
        .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
        .replace(/\\\//g, '/')
        .replace(/\(\?:\(\[\^\/]\+\?\)\)/g, () => {
            const key = keys.shift();

            return key ? `:${key.name}` : '';
        });

    return routePath.startsWith('/') ? routePath : `/${routePath}`;
}

function joinUrlPath(...parts: string[]): string {
    const urlPath = parts
        .flatMap((part) => part.split('/'))
        .filter(Boolean)
        .join('/');

    return `/${urlPath}`;
}

function logRoutes(layers: RouteLayer[], routePath: string, parentPath = ''): void {
    layers.forEach((layer) => {
        if (layer.route) {
            const methods = Object.keys(layer.route.methods)
                .map((method) => `[${method.toUpperCase()}]`)
                .join(', ');
            const fullPath = joinUrlPath(routePath, parentPath, layer.route.path);

            appLogger.info(`Registering ${methods} ${fullPath}`);
            return;
        }

        if (layer.name === 'router' && layer.handle?.stack) {
            logRoutes(layer.handle.stack, routePath, `${parentPath}${getLayerPath(layer)}`);
        }
    });
}

export async function loadRoutes(app: Express) {
    const modulesPath = path.resolve(currentDir, '../../../modules');
    const routeFiles = await fg('**/**.routes.{ts,js}', {
        cwd: modulesPath,
        absolute: true,
    });

    for (const file of routeFiles) {
        try {
            const moduleRoutes = await import(pathToFileURL(file).href);
            if (moduleRoutes.default) {
                const routePath = getRoutePath(file, modulesPath);
                const router = moduleRoutes.default;

                if (!router.stack || router.stack.length === 0) continue;

                app.use(`/${routePath}`, router);
                logRoutes(router.stack, routePath);

                appLogger.info('--------------------------------------------------------');
            }
        } catch (error) {
            appLogger.error(`Could not load routes from ${file}`, {
                message: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
}
