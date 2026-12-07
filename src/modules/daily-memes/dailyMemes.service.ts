import { randomInt } from 'node:crypto';
import { open, readdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { toUploadPublicPath } from '../../config/multer.js';
import { getRedisClient } from '../../config/redisClient.js';
import { appLogger } from '../../config/logger/appLogger.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { broadcastDailyMeme } from './sockets/dailyMemeSockets.js';
import { dailyMemeDirectory, dailyMemeExtensions } from './uploads/dailyMemes.upload.js';
import type { DailyMemeEvent, DailyMemeUploadResponse } from './types/dailyMemes.response.types.js';

export class DailyMemesService {
    /** Sprawdza zgodność nagłówka PNG, JPEG lub GIF z rozszerzeniem przesłanego pliku, przenosi go do katalogu memów i zwraca publiczną ścieżkę. */
    async addImage(filePath: string): Promise<DailyMemeUploadResponse> {
        const file = await open(filePath, 'r');
        const header = Buffer.alloc(12);
        try {
            await file.read(header, 0, header.length, 0);
        } finally {
            await file.close();
        }

        const extension = path.extname(filePath).toLowerCase();
        const isPng = header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
        const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
        const isGif = ['GIF87a', 'GIF89a'].includes(header.toString('ascii', 0, 6));
        const isValid = (extension === '.png' && isPng)
            || (['.jpg', '.jpeg'].includes(extension) && isJpeg)
            || (extension === '.gif' && isGif);

        if (!isValid) {
            throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Plik musi być obrazem PNG, JPEG lub GIF zgodnym z rozszerzeniem.');
        }

        const destination = path.join(dailyMemeDirectory, path.basename(filePath));
        await rename(filePath, destination);
        return { filePath: toUploadPublicPath(destination) };
    }

    /**
     * Losuje obraz z katalogu memów i wysyła go socketem dla podanej daty; przy braku obrazów kończy bez wysyłki.
     * Przed emisją rezerwuje klucz daty w Redisie przez NX na 48 godzin, ograniczając powtórzenia między instancjami.
     * Klucz oznacza próbę emisji, bez potwierdzania odbioru przez klientów.
     */
    async broadcastDailyMeme(date: string): Promise<void> {
        const files = await readdir(dailyMemeDirectory, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
            if (error.code === 'ENOENT') return [];
            throw error;
        });
        const images = files.filter((file) => file.isFile() && dailyMemeExtensions.includes(path.extname(file.name).toLowerCase()));
        if (images.length === 0) {
            appLogger.info('[daily-memes] No images available.');
            return;
        }

        const redis = await getRedisClient();
        const claimed = await redis.set(`monday:daily-meme:${date}`, 'sent', { NX: true, EX: 2 * 24 * 60 * 60 });
        if (!claimed) return;

        const image = images[randomInt(images.length)]!;
        const event: DailyMemeEvent = { date, filePath: toUploadPublicPath(path.join(dailyMemeDirectory, image.name)) };
        broadcastDailyMeme(event);
        appLogger.info('[daily-memes] Broadcast daily meme', event);
    }
}
