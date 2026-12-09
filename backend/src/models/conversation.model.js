import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: ["direct"],
            default: "direct",
            required: true,
        },

        participants: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
                required: true,
            },
        ],

        // A canonical key for the two participant IDs.
        // The unique index prevents duplicate direct conversations.
        participantsKey: {
            type: String,
            required: true,
            unique: true,
            select: false,
        },

        lastMessage: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Message",
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

conversationSchema.path("participants").validate(
    function (participants) {
        return (
            Array.isArray(participants) &&
            participants.length === 2 &&
            new Set(participants.map(String)).size === 2
        );
    },
    "A direct conversation must have exactly two unique participants."
);

conversationSchema.index({ participants: 1 });

// const Conversation =
//     mongoose.models.Conversation ||
//     mongoose.model("Conversation", conversationSchema);
const Conversation = mongoose.model("Conversation", conversationSchema);

export default Conversation;
