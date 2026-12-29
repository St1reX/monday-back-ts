import { lstat, readdir } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { isLibraryEntryName } from './schemas/dxfLibrary.schema.js';
import type { DxfLibraryFileRequest } from './types/requests/dxfLibrary.request.types.js';
import type { DxfLibraryEntryResponse } from './types/responses/dxfLibrary.response.types.js';

const libraryRoot = path.resolve(env.UPLOADS_ROOT_PATH, '..', 'dxf-library');
const collator = new Intl.Collator('pl', { numeric: true });

async function getEntryStats(filePath: string) {
    return lstat(filePath).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
        throw error;
    });
}

export class DxfLibraryService {
    /** Odczytuje strukturę biblioteki bez otwierania plików DXF i podążania za dowiązaniami. */
    async getLibrary(): Promise<DxfLibraryEntryResponse[]> {
        const root = await getEntryStats(libraryRoot);
        if (!root?.isDirectory()) return [];

        return this.readDirectory('');
    }

    private async readDirectory(directory: string): Promise<DxfLibraryEntryResponse[]> {
        const entries = await readdir(path.join(libraryRoot, directory), { withFileTypes: true })
            .catch((error: NodeJS.ErrnoException) => {
                if (error.code === 'ENOENT') return [];
                throw error;
            });
        const result: DxfLibraryEntryResponse[] = [];

        for (const entry of entries) {
            if (!isLibraryEntryName(entry.name)) continue;

            const relativePath = path.posix.join(directory, entry.name);
            if (entry.isDirectory()) {
                const children = await this.readDirectory(relativePath);
                result.push({ type: 'folder', name: entry.name, path: relativePath, children });
            } else if (entry.isFile() && path.extname(entry.name).toLowerCase() === '.dxf') {
                result.push({ type: 'file', name: entry.name, path: relativePath });
            }
        }

        return result.sort((a, b) => {
            if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
            return collator.compare(a.name, b.name);
        });
    }

    /** Sprawdza każdy segment, aby dowiązanie do katalogu nie pozwoliło wyjść poza bibliotekę. */
    async getFilePath(query: DxfLibraryFileRequest): Promise<string> {
        let current = libraryRoot;
        for (const segment of query.path.split('/')) {
            const directory = await getEntryStats(current);
            if (!directory?.isDirectory()) {
                throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Katalog nie istnieje w bibliotece DXF.');
            }
            current = path.join(current, segment);
        }

        const file = await getEntryStats(current);
        if (!file?.isFile()) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Plik DXF nie istnieje w bibliotece.');
        }

        return current;
    }
}
