import mongoose from "mongoose";

import Conversation from "../models/conversation.model.js";
import User from "../models/user.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

const populateConversation = (query) =>
    query
        .populate("participants", "username email")
        .populate({
            path: "lastMessage",
            select: "content messageType attachments sender createdAt",
            populate: {
                path: "sender",
                select: "username email",
            },
        });

// Create or retrieve a direct conversation.
export const createOrGetDirectConversation = asyncHandler(
    async (req, res) => {
        const { participantId } = req.body;
        const currentUserId = req.user._id.toString();

        if (participantId === currentUserId) {
            throw new ApiError(
                400,
                "You cannot create a conversation with yourself."
            );
        }

        const participantExists = await User.exists({
            _id: participantId,
        });

        if (!participantExists) {
            throw new ApiError(404, "User not found.");
        }

        const participantIds = [
            currentUserId,
            participantId,
        ].sort();

        const participantsKey = participantIds.join("_");

        const participants = participantIds.map(
            (id) => new mongoose.Types.ObjectId(id)
        );

        let conversation;

        try {
            conversation = await populateConversation(
                Conversation.findOneAndUpdate(
                    { participantsKey },
                    {
                        $setOnInsert: {
                            type: "direct",
                            participants,
                            participantsKey,
                        },
                    },
                    {
                        upsert: true,
                        returnDocument: "after",
                        runValidators: true,
                        setDefaultsOnInsert: true,
                    }
                )
            );
        } catch (error) {
            if (error.code !== 11000) {
                throw error;
            }

            conversation = await populateConversation(
                Conversation.findOne({ participantsKey })
            );
        }

        if (!conversation) {
            throw new ApiError(
                500,
                "Unable to create or retrieve conversation."
            );
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                conversation,
                "Conversation retrieved successfully."
            )
        );
    }
);

// Get all conversations for the current user.
export const getConversations = asyncHandler(
    async (req, res) => {
        const conversations = await populateConversation(
            Conversation.find({
                participants: req.user._id,
            }).sort({ updatedAt: -1 })
        );

        return res.status(200).json(
            new ApiResponse(
                200,
                conversations,
                "Conversations fetched successfully."
            )
        );
    }
);
