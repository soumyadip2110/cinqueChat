import Message from "../models/message.model.js";
import Conversation from "../models/conversation.model.js";
import { getIO } from "./index.js";

const getUserRoom = (userId) => `user:${userId}`;

export const publishMessageCreated = async (messageId) => {
    try {
        const message = await Message.findById(messageId)
            .populate("sender", "username email")
            .lean();

        if (!message) return;

        const conversation = await Conversation.findById(
            message.conversationId
        )
            .populate("participants", "username email")
            .populate({
                path: "lastMessage",
                populate: {
                    path: "sender",
                    select: "username email",
                },
            })
            .lean();

        if (!conversation) return;

        const io = getIO();

        // Notify every participant. The sender's other tabs/devices
        // also receive the event; the frontend will deduplicate it.
        conversation.participants.forEach((participant) => {
            const room = getUserRoom(participant._id);

            io.to(room).emit("message:new", {
                message,
            });

            io.to(room).emit("conversation:updated", {
                conversation,
            });
        });
    } catch (error) {
        console.error(
            "Unable to publish new message event:",
            error.message
        );
    }
};

export const publishMessageStatus = async (messageId) => {
    try {
        const message = await Message.findById(messageId)
            .select("sender conversationId deliveryStatuses")
            .lean();

        if (!message) return;

        const io = getIO();

        // Receipt updates are relevant to the original sender.
        io.to(getUserRoom(message.sender)).emit("message:status", {
            messageId: message._id,
            conversationId: message.conversationId,
            deliveryStatuses: message.deliveryStatuses,
        });
    } catch (error) {
        console.error(
            "Unable to publish message status event:",
            error.message
        );
    }
};
