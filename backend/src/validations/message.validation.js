import { z } from "zod";

export const sendMessageSchema = z.object({
    conversationId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    content: z.string().trim().min(1).max(5000),
    clientMessageId: z.string().uuid(),
});

export const sendBulkMessagesSchema = z.object({
    recipientIds: z
        .array(z.string().regex(/^[0-9a-fA-F]{24}$/))
        .min(1)
        .max(50)
        .refine(
            (ids) => new Set(ids.map((id) => id.toLowerCase())).size === ids.length,
            "Duplicate recipients are not allowed."
        ),
    content: z.string().trim().min(1).max(5000),
    clientMessageId: z.string().uuid(),
});

export const historyQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    before: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
});

export const syncQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    after: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
});
