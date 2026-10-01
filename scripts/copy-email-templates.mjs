import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';

const sourceDirectory = path.resolve('src/modules/email/templates');
const destinationDirectory = path.resolve('dist/modules/email/templates');

await mkdir(destinationDirectory, { recursive: true });
await cp(sourceDirectory, destinationDirectory, { recursive: true });
