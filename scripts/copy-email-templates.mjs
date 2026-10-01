import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';

/** @type {Array<[string, string]>} */
const directories = [
    ['src/modules/email/templates', 'dist/modules/email/templates'],
    ['src/modules/email/assets', 'dist/modules/email/assets'],
];

for (const [source, destination] of directories) {
    const sourceDirectory = path.resolve(source);
    const destinationDirectory = path.resolve(destination);
    await mkdir(destinationDirectory, { recursive: true });
    await cp(sourceDirectory, destinationDirectory, { recursive: true });
}
