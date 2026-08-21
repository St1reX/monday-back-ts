export const announcementReactions = {
    like: 'like',
    heart: 'heart',
    sad: 'sad',
} as const;

export type AnnouncementReaction = typeof announcementReactions[keyof typeof announcementReactions];

export const defaultAnnouncementReactionCounts = {
    [announcementReactions.like]: 0,
    [announcementReactions.heart]: 0,
    [announcementReactions.sad]: 0,
} satisfies Record<AnnouncementReaction, number>;
