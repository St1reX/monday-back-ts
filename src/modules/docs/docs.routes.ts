import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import swaggerUi, { type JsonObject } from 'swagger-ui-express';
import { parse } from 'yaml';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const openApiFilePath = path.resolve(currentDir, '../../../docs/openapi.yaml');
const openApiDocument = parse(readFileSync(openApiFilePath, 'utf8')) as JsonObject;

const docsRouter = Router();

docsRouter.get('/openapi.json', (_req, res) => {
    res.json(openApiDocument);
});

docsRouter.use('/', swaggerUi.serve);
docsRouter.get('/', swaggerUi.setup(openApiDocument, {
    customSiteTitle: 'Monday API documentation',
    swaggerOptions: {
        persistAuthorization: true,
    },
}));

export default docsRouter;
