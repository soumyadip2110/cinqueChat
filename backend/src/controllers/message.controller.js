import mongoose from "mongoose";

import Message from "../models/message.model.js";
import Conversation from "../models/conversation.model.js";
import User from "../models/user.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
    publishMessageCreated,
    publishMessageStatus,
} from "../socket/messageEvents.js";

// Create or retrieve a direct conversation.
// The sorted participant key prevents duplicate conversations.
const getOrCreateDirectConversation = async (userId, recipientId) => {
    const participantIds = [
        userId.toString(),
        recipientId.toString(),
    ].sort();

    const participantsKey = participantIds.join("_");

    const participants = participantIds.map(
        (id) => new mongoose.Types.ObjectId(id)
    );

    try {
        return await Conversation.findOneAndUpdate(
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
        );
    } catch (error) {
        if (error.code !== 11000) {
            throw error;
        }

        return Conversation.findOne({ participantsKey });
    }
};

// Save a message idempotently.
// Repeating the same operation returns the existing message.
const saveMessage = async ({
    conversationId,
    senderId,
    recipientId,
    content,
    clientMessageId,
    forwardBatchId = null,
}) => {
    const filter = {
        conversationId,
        sender: senderId,
        clientMessageId,
    };

    const messageData = {
        conversationId,
        sender: senderId,
        content,
        messageType: "text",
        clientMessageId,
        deliveryStatuses: [
            {
                user: recipientId,
                status: "pending",
            },
        ],
        ...(forwardBatchId && { forwardBatchId }),
    };

    let message;

    try {
        message = await Message.findOneAndUpdate(
            filter,
            {
                $setOnInsert: messageData,
            },
            {
                upsert: true,
                returnDocument: "after",
                runValidators: true,
                setDefaultsOnInsert: true,
            }
        );
    } catch (error) {
        if (error.code !== 11000) {
            throw error;
        }

        message = await Message.findOne(filter);
    }

    if (!message) {
        throw new ApiError(500, "Unable to save message.");
    }

    // Update the conversation's latest message only when this
    // message is at least as recent as its current activity.
    await Conversation.updateOne(
        {
            _id: conversationId,
            updatedAt: { $lte: message.createdAt },
        },
        {
            $set: {
                lastMessage: message._id,
                updatedAt: message.createdAt,
            },
        }
    );

    return message;
};

// Send one text message.
export const sendMessage = asyncHandler(async (req, res) => {
    const { conversationId, content, clientMessageId } = req.body;
    const senderId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        throw new ApiError(400, "Invalid conversation ID.");
    }

    const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: senderId,
    });

    if (!conversation) {
        throw new ApiError(
            404,
            "Conversation not found or access denied."
        );
    }

    const recipient = conversation.participants.find(
        (participant) =>
            participant.toString() !== senderId.toString()
    );

    if (!recipient) {
        throw new ApiError(400, "Invalid conversation participants.");
    }

    const message = await saveMessage({
        conversationId: conversation._id,
        senderId,
        recipientId: recipient,
        content,
        clientMessageId,
    });

    await publishMessageCreated(message._id);

    return res.status(201).json(
        new ApiResponse(
            201,
            message,
            "Message saved successfully."
        )
    );
});

// Send the same text message to multiple recipients.
export const sendBulkMessages = asyncHandler(async (req, res) => {
    const { recipientIds, content, clientMessageId } = req.body;
    const senderId = req.user._id;

    if (recipientIds.includes(senderId.toString())) {
        throw new ApiError(
            400,
            "You cannot include yourself as a recipient."
        );
    }

    // Verify that every recipient exists before creating messages.
    const existingUsers = await User.find({
        _id: { $in: recipientIds },
    }).select("_id");

    if (existingUsers.length !== recipientIds.length) {
        throw new ApiError(
            404,
            "One or more recipients could not be found."
        );
    }

    // Process every recipient independently.
    const settledResults = await Promise.allSettled(
        recipientIds.map(async (recipientId) => {
            const conversation = await getOrCreateDirectConversation(
                senderId,
                recipientId
            );

            if (!conversation) {
                throw new ApiError(
                    500,
                    "Unable to create recipient conversation."
                );
            }

            const message = await saveMessage({
                conversationId: conversation._id,
                senderId,
                recipientId,
                content,

                // Keep the same idempotency key for this recipient
                // whenever the original bulk operation is retried.
                clientMessageId: `${clientMessageId}:${recipientId}`,

                // Associate all messages from this bulk operation.
                forwardBatchId: clientMessageId,
            });

            await publishMessageCreated(message._id);

            return {
                recipientId,
                message,
            };
        })
    );

    const results = settledResults.map((result, index) => {
        if (result.status === "fulfilled") {
            return {
                recipientId: result.value.recipientId,
                status: "sent",
                message: result.value.message,
            };
        }

        // Do not expose internal database or server error details.
        return {
            recipientId: recipientIds[index],
            status: "failed",
            message:
                "Unable to send message to this recipient. Please retry.",
        };
    });

    const messages = results
        .filter((result) => result.status === "sent")
        .map((result) => result.message);

    const failedRecipients = results.filter(
        (result) => result.status === "failed"
    );

    const successCount = messages.length;
    const failureCount = failedRecipients.length;

    // 201: every recipient succeeded.
    // 207: at least one recipient failed (including when all failed).
    const statusCode = failureCount > 0 ? 207 : 201;

    return res.status(statusCode).json(
        new ApiResponse(
            statusCode,
            {
                forwardBatchId: clientMessageId,
                successCount,
                failureCount,
                messages,
                results,
            },
            failureCount > 0
                ? "Bulk message completed with some failures."
                : "Bulk messages saved successfully."
        )
    );
});

// Get paginated conversation history.
export const getConversationMessages = asyncHandler(
    async (req, res) => {
        const { conversationId } = req.params;
        const { limit, before } = req.validatedQuery;

        if (!mongoose.Types.ObjectId.isValid(conversationId)) {
            throw new ApiError(400, "Invalid conversation ID.");
        }

        const conversation = await Conversation.exists({
            _id: conversationId,
            participants: req.user._id,
        });

        if (!conversation) {
            throw new ApiError(
                404,
                "Conversation not found or access denied."
            );
        }

        const filter = { conversationId };

        if (before) {
            const cursorMessage = await Message.findOne({
                _id: before,
                conversationId,
            }).select("createdAt");

            if (!cursorMessage) {
                throw new ApiError(400, "Invalid message cursor.");
            }

            filter.$or = [
                { createdAt: { $lt: cursorMessage.createdAt } },
                {
                    createdAt: cursorMessage.createdAt,
                    _id: { $lt: cursorMessage._id },
                },
            ];
        }

        const messages = await Message.find(filter)
            .populate("sender", "username")
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit + 1);

        const hasMore = messages.length > limit;
        const pageMessages = messages.slice(0, limit);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    messages: pageMessages,
                    hasMore,
                    nextCursor: hasMore
                        ? pageMessages[pageMessages.length - 1]._id
                        : null,
                },
                "Messages fetched successfully."
            )
        );
    }
);

// Fetch pending messages for the authenticated recipient.
export const syncPendingMessages = asyncHandler(
    async (req, res) => {
        const { limit, after } = req.validatedQuery;
        const userId = req.user._id;

        const filter = {
            deliveryStatuses: {
                $elemMatch: {
                    user: userId,
                    status: "pending",
                },
            },
        };

        if (after) {
            // The cursor must belong to a message addressed to this user.
            // It does not need to remain pending: its delivery status may
            // already be delivered or read when the next sync is requested.
            const cursorMessage = await Message.findOne({
                _id: after,
                "deliveryStatuses.user": userId,
            }).select("createdAt");

            if (!cursorMessage) {
                throw new ApiError(400, "Invalid sync cursor.");
            }

            filter.$and = [
                {
                    $or: [
                        {
                            createdAt: {
                                $gt: cursorMessage.createdAt,
                            },
                        },
                        {
                            createdAt: cursorMessage.createdAt,
                            _id: { $gt: cursorMessage._id },
                        },
                    ],
                },
            ];
        }

        const messages = await Message.find(filter)
            .populate("sender", "username")
            .populate("conversationId", "participants")
            .sort({ createdAt: 1, _id: 1 })
            .limit(limit + 1);

        const hasMore = messages.length > limit;
        const pageMessages = messages.slice(0, limit);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    messages: pageMessages,
                    hasMore,
                    nextCursor: hasMore
                        ? pageMessages[pageMessages.length - 1]._id
                        : null,
                },
                "Pending messages fetched successfully."
            )
        );
    }
);

// Acknowledge that the recipient has received a message.
export const markMessageDelivered = asyncHandler(
    async (req, res) => {
        const { messageId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(messageId)) {
            throw new ApiError(400, "Invalid message ID.");
        }

        const message = await Message.findById(messageId);

        if (!message) {
            throw new ApiError(404, "Message not found.");
        }

        const delivery = message.deliveryStatuses.find(
            (item) =>
                item.user.toString() === req.user._id.toString()
        );

        if (!delivery) {
            throw new ApiError(
                403,
                "You are not a recipient of this message."
            );
        }

        if (delivery.status === "pending") {
            const deliveredAt = new Date();

            await Message.updateOne(
                {
                    _id: messageId,
                    deliveryStatuses: {
                        $elemMatch: {
                            user: req.user._id,
                            status: "pending",
                        },
                    },
                },
                {
                    $set: {
                        "deliveryStatuses.$.status": "delivered",
                        "deliveryStatuses.$.deliveredAt": deliveredAt,
                    },
                }
            );
        }

        const updatedMessage = await Message.findById(messageId);

        await publishMessageStatus(updatedMessage._id);

        return res.status(200).json(
            new ApiResponse(
                200,
                updatedMessage,
                "Message delivery acknowledged."
            )
        );
    }
);

// Mark a received message as read.
export const markMessageRead = asyncHandler(
    async (req, res) => {
        const { messageId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(messageId)) {
            throw new ApiError(400, "Invalid message ID.");
        }

        const message = await Message.findById(messageId);

        if (!message) {
            throw new ApiError(404, "Message not found.");
        }

        const delivery = message.deliveryStatuses.find(
            (item) =>
                item.user.toString() === req.user._id.toString()
        );

        if (!delivery) {
            throw new ApiError(
                403,
                "You are not a recipient of this message."
            );
        }

        if (delivery.status !== "read") {
            const now = new Date();

            await Message.updateOne(
                {
                    _id: messageId,
                    deliveryStatuses: {
                        $elemMatch: {
                            user: req.user._id,
                            status: { $in: ["pending", "delivered"] },
                        },
                    },
                },
                {
                    $set: {
                        "deliveryStatuses.$.status": "read",
                        "deliveryStatuses.$.deliveredAt":
                            delivery.deliveredAt || now,
                        "deliveryStatuses.$.readAt": now,
                    },
                }
            );
        }

        const updatedMessage = await Message.findById(messageId);

        await publishMessageStatus(updatedMessage._id);

        return res.status(200).json(
            new ApiResponse(
                200,
                updatedMessage,
                "Message marked as read."
            )
        );
    }
);
