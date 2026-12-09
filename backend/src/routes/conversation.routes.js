import { Router } from "express";
import { z } from "zod";

import {
    createOrGetDirectConversation,
    getConversations,
} from "../controllers/conversation.controller.js";

import verifyJWT from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";

const router = Router();

const createDirectConversationSchema = z.object({
    participantId: z
        .string()
        .regex(/^[0-9a-fA-F]{24}$/, "Invalid participant ID."),
});

// Create or retrieve a direct conversation.
router.post(
    "/",
    verifyJWT,
    validate(createDirectConversationSchema),
    createOrGetDirectConversation
);

// Get conversations belonging to the authenticated user.
router.get(
    "/",
    verifyJWT,
    getConversations
);

export default router;
