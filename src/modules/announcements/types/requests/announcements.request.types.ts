import type { z } from 'zod';
import type {
    addAnnouncementCommentSchema,
    announcementSchema,
    toggleAnnouncementReactionSchema,
} from '../../schemas/announcements.schema.js';

export type AnnouncementRequest = z.infer<typeof announcementSchema>;

export type AddAnnouncementCommentRequest = z.infer<typeof addAnnouncementCommentSchema>;

export type ToggleAnnouncementReactionRequest = z.infer<typeof toggleAnnouncementReactionSchema>;
