import { z } from 'zod';
import { nonEmptyStringSchema, positiveIntSchema } from '../../../shared/schemas/common.schema.js';
import { announcementReactions } from '../constants/announcements.const.js';

export const announcementIdSchema = z.object({
    id: positiveIntSchema,
});

export const announcementSchema = z.object({
    title: nonEmptyStringSchema,
    content: nonEmptyStringSchema,
    targetUserIds: z.array(positiveIntSchema).optional().default([]),
});

export const addAnnouncementCommentSchema = z.object({
    comment: nonEmptyStringSchema.max(1000),
    parentCommentId: positiveIntSchema.nullable().optional(),
});

export const toggleAnnouncementReactionSchema = z.object({
    reaction: z.enum([
        announcementReactions.like,
        announcementReactions.heart,
        announcementReactions.sad,
    ]),
});
