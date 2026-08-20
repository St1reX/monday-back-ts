import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fg from 'fast-glob';
import type { Express } from 'express';
import { appLogger } from '../../config/logger/appLogger.js';
import { toKebabCase } from './stringUtils.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

export async function loadRoutes(app: Express) {
    const modulesPath = path.resolve(currentDir, '../../modules');
    const routeFiles = await fg('**/**.routes.{ts,js}', {
        cwd: modulesPath,
        absolute: true,
    });

    for (const file of routeFiles) {
        try {
            const moduleRoutes = await import(pathToFileURL(file).href);

            if (moduleRoutes.default) {
                let routePath = path
                    .relative(modulesPath, path.dirname(file))
                    .split(path.sep)
                    .join('/');
                const router = moduleRoutes.default;

                if (!router.stack || router.stack.length === 0) continue;

                routePath = toKebabCase(routePath);

                app.use(`/${routePath}`, router);

                router.stack.forEach((layer: { route?: { methods: Record<string, boolean>; path: string } }) => {
                    if (layer.route) {
                        const methods = Object.keys(layer.route.methods)
                            .map((method) => `[${method.toUpperCase()}]`)
                            .join(', ');
                        const fullPath = path
                            .join('/', routePath, layer.route.path)
                            .replace(/\/$/, '');
                        appLogger.info(`Registering ${methods} ${fullPath}`);
                    }
                });

                appLogger.info('--------------------------------------------------------');
            }
        } catch (error) {
            appLogger.error(`Could not load routes from ${file}`, {
                message: error instanceof Error ? error.message : String(error),
            });
        }
    }
}
