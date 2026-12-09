import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
    {
        publicId: {
            type: String,
            required: true,
        },
        secureUrl: {
            type: String,
            required: true,
        },
        resourceType: {
            type: String,
            enum: ["image", "raw", "video"],
            required: true,
        },
        format: String,
        originalName: String,
        mimeType: String,
        size: Number,
    },
    { _id: false }
);

const deliveryStatusSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        status: {
            type: String,
            enum: ["pending", "delivered", "read"],
            default: "pending",
            required: true,
        },
        deliveredAt: Date,
        readAt: Date,
    },
    { _id: false }
);

const messageSchema = new mongoose.Schema(
    {
        conversationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Conversation",
            required: true,
        },

        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        content: {
            type: String,
            default: "",
            trim: true,
            maxlength: 5000,
        },

        messageType: {
            type: String,
            enum: ["text", "image", "file"],
            default: "text",
            required: true,
        },

        attachments: {
            type: [attachmentSchema],
            default: [],
        },

        // Identifies one logical send operation from the client.
        clientMessageId: {
            type: String,
            required: true,
        },

        // Groups messages created by one bulk-send operation.
        forwardBatchId: {
            type: String,
            default: null,
        },

        deliveryStatuses: {
            type: [deliveryStatusSchema],
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

// A retry in the same conversation must not create another message.
messageSchema.index(
    {
        sender: 1,
        conversationId: 1,
        clientMessageId: 1,
    },
    { unique: true }
);

// Efficient conversation history pagination.
messageSchema.index({
    conversationId: 1,
    createdAt: -1,
    _id: -1,
});

// Efficient pending-message synchronization.
messageSchema.index({
    "deliveryStatuses.user": 1,
    "deliveryStatuses.status": 1,
    createdAt: 1,
    _id: 1,
});

const Message =
    mongoose.models.Message ||
    mongoose.model("Message", messageSchema);

export default Message;
