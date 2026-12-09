import { Router } from "express";
import { z } from "zod";

import {
    sendMessage,
    sendBulkMessages,
    getConversationMessages,
    syncPendingMessages,
    markMessageDelivered,
    markMessageRead,
} from "../controllers/message.controller.js";

import verifyJWT from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";

const router = Router();

const sendMessageSchema = z.object({
    conversationId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    content: z.string().trim().min(1).max(5000),
    clientMessageId: z.string().uuid(),
});

const sendBulkMessagesSchema = z.object({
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

const historyQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    before: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
});

const syncQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    after: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
});

// All message endpoints require authentication.
router.use(verifyJWT);

// Send one message.
router.post(
    "/",
    validate(sendMessageSchema),
    sendMessage
);

// Bulk send.
router.post(
    "/bulk",
    validate(sendBulkMessagesSchema),
    sendBulkMessages
);

// Pending-message synchronization.
// Keep this before the /:conversationId route.
router.get(
    "/sync",
    validate(syncQuerySchema, "query"),
    syncPendingMessages
);

// Conversation history.
router.get(
    "/:conversationId",
    validate(historyQuerySchema, "query"),
    getConversationMessages
);

// Delivery and read acknowledgements.
router.patch(
    "/:messageId/delivered",
    markMessageDelivered
);

router.patch(
    "/:messageId/read",
    markMessageRead
);

export default router;
