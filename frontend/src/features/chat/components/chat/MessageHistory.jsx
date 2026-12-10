import { useLayoutEffect, useRef } from "react";
import { useConversationMessages } from "../../hooks/useConversationMessages";

const MessageHistory = ({ conversationId, currentUserId }) => {
    const {
        messages,
        isLoading,
        isLoadingOlder,
        error,
        olderError,
        hasMore,
        fetchLatestMessages,
        loadOlderMessages,
    } = useConversationMessages(conversationId);

    const messagesContainerRef = useRef(null);
    const shouldScrollToBottom = useRef(false);
    const previousScrollPosition = useRef(null);

    // Scroll to the latest message after the initial page loads.
    useLayoutEffect(() => {
        const container = messagesContainerRef.current;

        if (!container || isLoading) return;

        if (shouldScrollToBottom.current) {
            container.scrollTop = container.scrollHeight;
            shouldScrollToBottom.current = false;
        } else if (previousScrollPosition.current) {
            // Preserve the visible position after older messages are prepended.
            const { height, top } = previousScrollPosition.current;

            container.scrollTop =
                top + (container.scrollHeight - height);

            previousScrollPosition.current = null;
        }
    }, [messages, isLoading]);

    const handleLoadOlder = async () => {
        const container = messagesContainerRef.current;

        if (!container) return;

        previousScrollPosition.current = {
            height: container.scrollHeight,
            top: container.scrollTop,
        };

        const loaded = await loadOlderMessages();

        if (!loaded) {
            previousScrollPosition.current = null;
        }
    };

    // Mark the next successful initial load for bottom scrolling.
    // This runs when the selected conversation changes.
    const previousConversationId = useRef(conversationId);

    if (previousConversationId.current !== conversationId) {
        previousConversationId.current = conversationId;
        shouldScrollToBottom.current = true;
        previousScrollPosition.current = null;
    }

    if (isLoading) {
        return (
            <div className="flex flex-1 items-center justify-center">
                <p className="text-gray-500">Loading messages...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex flex-1 flex-col items-center justify-center gap-3">
                <p className="text-red-500">{error}</p>
                <button
                    onClick={fetchLatestMessages}
                    className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
                >
                    Retry
                </button>
            </div>
        );
    }

    return (
        <div
            ref={messagesContainerRef}
            className="flex-1 overflow-y-auto px-4 py-3"
        >
            {hasMore && (
                <div className="mb-4 flex flex-col items-center gap-2">
                    <button
                        onClick={handleLoadOlder}
                        disabled={isLoadingOlder}
                        className="rounded bg-gray-200 px-4 py-2 text-sm hover:bg-gray-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isLoadingOlder
                            ? "Loading..."
                            : "Load older messages"}
                    </button>

                    {olderError && (
                        <div className="flex items-center gap-2 text-sm text-red-500">
                            <span>{olderError}</span>
                            <button
                                onClick={handleLoadOlder}
                                className="underline"
                            >
                                Retry
                            </button>
                        </div>
                    )}
                </div>
            )}

            {messages.length === 0 ? (
                <p className="py-8 text-center text-gray-500">
                    No messages yet. Start the conversation!
                </p>
            ) : (
                <div className="flex flex-col gap-3">
                    {messages.map((message) => {
                        const senderId =
                            message.sender?._id || message.sender;

                        const isOwnMessage =
                            String(senderId) === String(currentUserId);

                        return (
                            <div
                                key={message._id}
                                className={`flex ${isOwnMessage
                                    ? "justify-end"
                                    : "justify-start"
                                    }`}
                            >
                                <div
                                    className={`max-w-[75%] rounded-lg px-4 py-2 ${isOwnMessage
                                        ? "bg-blue-600 text-white"
                                        : "bg-gray-200 text-gray-900"
                                        }`}
                                >
                                    <p className="whitespace-pre-wrap break-words">
                                        {message.content}
                                    </p>

                                    <p
                                        className={`mt-1 text-right text-xs ${isOwnMessage
                                            ? "text-blue-100"
                                            : "text-gray-500"
                                            }`}
                                    >
                                        {new Date(
                                            message.createdAt
                                        ).toLocaleTimeString([], {
                                            hour: "2-digit",
                                            minute: "2-digit",
                                        })}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default MessageHistory;
