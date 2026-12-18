import mongoose from "mongoose";

import Conversation from "../models/conversation.model.js";

import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";

const verifyConversationParticipant = asyncHandler(
    async (req, res, next) => {
        const { conversationId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(conversationId)) {
            throw new ApiError(400, "Invalid conversation ID.");
        }

        const conversation = await Conversation.findOne({
            _id: conversationId,
            participants: req.user._id,
        });

        if (!conversation) {
            throw new ApiError(
                404,
                "Conversation not found or access denied."
            );
        }

        // Reuse the verified conversation in the controller.
        req.conversation = conversation;

        next();
    }
);

export default verifyConversationParticipant;
