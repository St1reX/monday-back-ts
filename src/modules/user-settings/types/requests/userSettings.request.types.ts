import type { z } from 'zod';
import type { saveUserSettingSchema } from '../../schemas/userSettings.schema.js';

export type SaveUserSettingRequest = z.infer<typeof saveUserSettingSchema>;
