const ConversationList = ({
    conversations,
    currentUserId,
    selectedConversationId,
    onSelectConversation,
    isLoading,
    error,
}) => {
    if (isLoading) {
        return (
            <p className="py-4 text-center text-sm text-gray-500">
                Loading conversations...
            </p>
        );
    }

    if (error) {
        return (
            <p className="py-4 text-sm text-red-600">
                {error}
            </p>
        );
    }

    if (conversations.length === 0) {
        return (
            <p className="py-4 text-sm text-gray-500">
                No conversations yet. Search for someone to start one.
            </p>
        );
    }

    return (
        <div className="divide-y divide-gray-100 rounded-lg border">
            {conversations.map((conversation) => {
                const otherParticipant = conversation.participants.find(
                    (participant) => participant._id !== currentUserId
                );

                if (!otherParticipant) return null;

                const isSelected =
                    conversation._id === selectedConversationId;

                return (
                    <button
                        key={conversation._id}
                        type="button"
                        onClick={() => onSelectConversation(conversation)}
                        className={`w-full rounded-lg px-4 py-3 text-left transition ${isSelected
                            ? "bg-blue-50"
                            : "hover:bg-gray-50"
                            }`}
                    >
                        <p className="font-medium text-gray-900">
                            {otherParticipant.username}
                        </p>

                        <p className="mt-1 text-sm text-gray-500">
                            {otherParticipant.email}
                        </p>
                    </button>
                );
            })}
        </div>
    );
};

export default ConversationList;