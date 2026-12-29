import { constants, copyFile, lstat, readdir, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { toUploadPublicPath } from '../../config/multer.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { assertDepartmentAccess } from '../../shared/access/access.service.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import type { AppUser } from '../../types/appUser.types.js';
import { toProductFileResponse } from '../products/mappers/product.mapper.js';
import { ProductsRepository } from '../products/repository/products.repository.js';
import type { ProductFileResponse } from '../products/types/responses/products.response.types.js';
import { prepareProductUploadPath } from '../products/uploads/products.upload.js';
import { isLibraryEntryName } from './schemas/dxfLibrary.schema.js';
import type { AssignDxfLibraryFileRequest, DxfLibraryFileRequest } from './types/requests/dxfLibrary.request.types.js';
import type { DxfLibraryEntryResponse } from './types/responses/dxfLibrary.response.types.js';

const libraryRoot = path.resolve(env.UPLOADS_ROOT_PATH, '..', 'dxf-library');
const productsRepository = new ProductsRepository();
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

    /** Tylko pierwsze przeniesienie tego samego pliku może się udać. Zapis w bazie następuje po nim. */
    async assignFile(input: AssignDxfLibraryFileRequest, user: AppUser): Promise<ProductFileResponse> {
        const product = await productsRepository.findProductById(input.productId);
        if (!product) {
            throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Produkt nie istnieje.');
        }
        assertDepartmentAccess(user, { department: product.department.slug, level: accessLevels.write });

        const source = await this.getFilePath(input);
        const target = await prepareProductUploadPath(product.skuCode, 'dxfs', '.dxf');
        await rename(source, target).catch((error: NodeJS.ErrnoException) => {
            if (error.code === 'ENOENT') {
                throw new AppError(ErrorNames.CONFLICT, 409, 'Plik został już przypisany lub przeniesiony.');
            }
            throw error;
        });

        const file = await productsRepository.createDxfFile({
            productId: product.id,
            filePath: toUploadPublicPath(target),
            originalName: path.basename(source),
        }).catch(async (error: unknown) => {
            // Nie nadpisuj nowego pliku, jeśli ktoś w międzyczasie zajął pierwotną ścieżkę.
            try {
                await copyFile(target, source, constants.COPYFILE_EXCL);
                await unlink(target);
            } catch (restoreError) {
                throw new AggregateError([error, restoreError], `Nie udało się przywrócić DXF z ${target} do ${source}.`);
            }
            throw error;
        });

        return toProductFileResponse(file);
    }
}
