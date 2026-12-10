import { Router } from "express";

import {
    sendMessage,
    sendBulkMessages,
    getConversationMessages,
    syncPendingMessages,
    markMessageDelivered,
    markMessageRead,
} from "../controllers/message.controller.js";

import verifyJWT from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";

import {
    sendMessageSchema,
    sendBulkMessagesSchema,
    historyQuerySchema,
    syncQuerySchema,
} from "../validations/message.validation.js";

const router = Router();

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
