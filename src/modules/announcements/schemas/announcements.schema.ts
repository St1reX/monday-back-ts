import { z } from 'zod';
import { announcementReactions } from '../constants/announcements.const.js';

export const announcementIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const announcementSchema = z.object({
    title: z.string().trim().min(1),
    content: z.string().trim().min(1),
    targetUserIds: z.array(z.coerce.number().int().positive()).optional().default([]),
});

export const addAnnouncementCommentSchema = z.object({
    comment: z.string().trim().min(1).max(1000),
    parentCommentId: z.coerce.number().int().positive().nullable().optional(),
});

export const toggleAnnouncementReactionSchema = z.object({
    reaction: z.enum([
        announcementReactions.like,
        announcementReactions.heart,
        announcementReactions.sad,
    ]),
});
