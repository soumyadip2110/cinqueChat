import mongoose from "mongoose";

import Conversation from "../models/conversation.model.js";
import User from "../models/user.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

export const createOrGetDirectConversation = asyncHandler(
    async (req, res) => {
        const { participantId } = req.body;
        const currentUserId = req.user._id.toString();

        // Prevent creating a conversation with yourself.
        if (participantId === currentUserId) {
            throw new ApiError(
                400,
                "You cannot create a conversation with yourself."
            );
        }

        // Check whether the other user exists.
        const participantExists = await User.exists({
            _id: participantId,
        });

        if (!participantExists) {
            throw new ApiError(404, "User not found.");
        }

        // Always sort IDs so both users generate the same key,
        // regardless of who initiates the conversation.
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
            conversation = await Conversation.findOneAndUpdate(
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
            ).populate("participants", "username email");
        } catch (error) {
            // Another simultaneous request may have created
            // the same conversation first.
            if (error.code !== 11000) {
                throw error;
            }

            conversation = await Conversation.findOne({
                participantsKey,
            }).populate("participants", "username email");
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

export const getConversations = asyncHandler(
    async (req, res) => {
        const conversations = await Conversation.find({
            participants: req.user._id,
        })
            .populate("participants", "username email")
            .sort({ updatedAt: -1 });

        return res.status(200).json(
            new ApiResponse(
                200,
                conversations,
                "Conversations fetched successfully."
            )
        );
    }
);
