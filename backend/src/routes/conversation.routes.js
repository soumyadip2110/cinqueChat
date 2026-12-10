import { Router } from "express";

import {
    createOrGetDirectConversation,
    getConversations,
} from "../controllers/conversation.controller.js";

import verifyJWT from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";

import {
    createDirectConversationSchema,
} from "../validations/conversation.validation.js";

const router = Router();

router.post(
    "/",
    verifyJWT,
    validate(createDirectConversationSchema),
    createOrGetDirectConversation
);

router.get(
    "/",
    verifyJWT,
    getConversations
);

export default router;
