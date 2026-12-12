import { MessageCircle } from "lucide-react";

const getInitials = (name = "") => {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || "")
        .join("");
};

const ConversationList = ({
    conversations = [],
    currentUserId,
    selectedConversationId,
    onSelectConversation,
    isLoading,
    error,
    onlineUserIds = new Set(),
}) => {
    if (isLoading) {
        return (
            <div className="space-y-2 px-1 py-2">
                {Array.from({ length: 5 }).map((_, index) => (
                    <div
                        key={index}
                        className="flex animate-pulse items-center gap-3 rounded-xl p-3"
                    >
                        <div className="h-11 w-11 shrink-0 rounded-full bg-slate-100" />
                        <div className="min-w-0 flex-1 space-y-2">
                            <div className="h-3 w-2/3 rounded bg-slate-100" />
                            <div className="h-2.5 w-1/2 rounded bg-slate-100" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (error) {
        return (
            <div className="mx-1 rounded-xl bg-red-50 px-4 py-5 text-center">
                <p className="text-sm font-medium text-red-700">
                    Unable to load conversations
                </p>
                <p className="mt-1 text-xs leading-5 text-red-600">
                    {error}
                </p>
            </div>
        );
    }

    if (conversations.length === 0) {
        return (
            <div className="px-4 py-12 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <MessageCircle size={25} strokeWidth={1.7} />
                </div>

                <p className="mt-4 text-sm font-semibold text-slate-700">
                    No conversations yet
                </p>

                <p className="mx-auto mt-1 max-w-[220px] text-xs leading-5 text-slate-400">
                    Search for someone above to start your first conversation.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-1">
            {conversations.map((conversation) => {
                const otherParticipant = conversation.participants?.find(
                    (participant) =>
                        String(participant?._id || participant) !==
                        String(currentUserId)
                );

                if (!otherParticipant || typeof otherParticipant !== "object") {
                    return null;
                }

                const isSelected =
                    conversation._id === selectedConversationId;

                const isOnline = onlineUserIds.has(
                    String(otherParticipant._id)
                );

                const lastMessage =
                    typeof conversation.lastMessage === "string"
                        ? conversation.lastMessage
                        : conversation.lastMessage;

                const lastMessagePreview =
                    (typeof lastMessage === "string" ? lastMessage : lastMessage?.content) ||
                    (lastMessage?.messageType === "image"
                        ? "Photo"
                        : lastMessage?.messageType === "file"
                            ? "File"
                            : "");
                return (
                    <button
                        key={conversation._id}
                        type="button"
                        onClick={() => onSelectConversation(conversation)}
                        className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${isSelected
                            ? "bg-blue-50"
                            : "hover:bg-slate-50"
                            }`}
                    >
                        {/* Avatar */}
                        <div
                            className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${isSelected
                                ? "bg-blue-100 text-blue-700"
                                : "bg-slate-100 text-slate-600"
                                }`}
                        >
                            {getInitials(otherParticipant.username)}

                            {isOnline && (
                                <span
                                    className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500"
                                    title="Online"
                                />
                            )}
                        </div>

                        {/* Conversation details */}
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                                <p
                                    className={`truncate text-sm ${isSelected
                                        ? "font-semibold text-blue-900"
                                        : "font-semibold text-slate-800"
                                        }`}
                                >
                                    {otherParticipant.username}
                                </p>
                            </div>

                            <p className="mt-1 truncate text-xs text-slate-500">
                                {lastMessagePreview ||
                                    otherParticipant.email ||
                                    "Start a conversation"}
                            </p>
                        </div>

                        {isSelected && (
                            <div className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                        )}
                    </button>
                );
            })}
        </div>
    );
};

export default ConversationList;
