import { useLayoutEffect, useMemo, useRef } from "react";

import { useConversationMessages } from "../../hooks/useConversationMessages";
import { useMessageReadReceipts } from "../../hooks/useMessageReadReceipts";

import MessageComposer from "./MessageComposer";

const MessageHistory = ({
    conversationId,
    currentUserId,
    recipientId,
    syncedMessages = [],
}) => {
    const {
        messages,
        isLoading,
        isLoadingOlder,
        error,
        olderError,
        hasMore,
        fetchLatestMessages,
        loadOlderMessages,
        sendTextMessage,
    } = useConversationMessages(conversationId);

    const messagesContainerRef = useRef(null);
    const shouldScrollToBottom = useRef(true);
    const previousScrollPosition = useRef(null);
    const previousConversationId = useRef(conversationId);

    // Reset scroll tracking when the selected conversation changes.
    if (previousConversationId.current !== conversationId) {
        previousConversationId.current = conversationId;
        shouldScrollToBottom.current = true;
        previousScrollPosition.current = null;
    }

    // Merge history messages with messages received through pending sync.
    const displayedMessages = useMemo(() => {
        const messageMap = new Map();

        messages.forEach((message) => {
            messageMap.set(message._id, message);
        });

        syncedMessages.forEach((message) => {
            const existing = messageMap.get(message._id);

            messageMap.set(message._id, {
                ...existing,
                ...message,
                sender: message.sender?.username
                    ? message.sender
                    : existing?.sender || message.sender,
            });
        });

        return Array.from(messageMap.values()).sort((a, b) => {
            const dateDifference =
                new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime();

            if (dateDifference !== 0) {
                return dateDifference;
            }

            return String(a._id).localeCompare(String(b._id));
        });
    }, [messages, syncedMessages]);

    // Mark incoming messages as read when this conversation is visible.
    const { deliveryStatusesByMessage } = useMessageReadReceipts({
        messages: displayedMessages,
        conversationId,
        currentUserId,
    });

    // Preserve the user's scroll position when older messages are loaded.
    useLayoutEffect(() => {
        const container = messagesContainerRef.current;

        if (!container || isLoading) return;

        if (shouldScrollToBottom.current) {
            container.scrollTop = container.scrollHeight;
            shouldScrollToBottom.current = false;
        } else if (previousScrollPosition.current) {
            const { height, top } = previousScrollPosition.current;

            container.scrollTop =
                top + (container.scrollHeight - height);

            previousScrollPosition.current = null;
        }
    }, [displayedMessages, isLoading]);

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

    const getMessageStatus = (message) => {
        if (!recipientId) return "Sent";

        const statuses =
            deliveryStatusesByMessage[message._id] ||
            message.deliveryStatuses ||
            [];

        const recipientDelivery = statuses.find(
            (item) =>
                String(item.user?._id || item.user) ===
                String(recipientId)
        );

        if (recipientDelivery?.status === "read") {
            return "Read";
        }

        if (recipientDelivery?.status === "delivered") {
            return "Delivered";
        }

        return "Sent";
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div
                ref={messagesContainerRef}
                className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
            >
                {isLoading ? (
                    <div className="flex h-full items-center justify-center">
                        <p className="text-gray-500">
                            Loading messages...
                        </p>
                    </div>
                ) : error ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3">
                        <p className="text-red-500">{error}</p>

                        <button
                            type="button"
                            onClick={fetchLatestMessages}
                            className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
                        >
                            Retry
                        </button>
                    </div>
                ) : (
                    <>
                        {hasMore && (
                            <div className="mb-4 flex flex-col items-center gap-2">
                                <button
                                    type="button"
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
                                            type="button"
                                            onClick={handleLoadOlder}
                                            className="underline"
                                        >
                                            Retry
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {displayedMessages.length === 0 ? (
                            <p className="py-8 text-center text-gray-500">
                                No messages yet. Start the conversation!
                            </p>
                        ) : (
                            <div className="flex flex-col gap-3">
                                {displayedMessages.map((message) => {
                                    const senderId =
                                        message.sender?._id ||
                                        message.sender;

                                    const isOwnMessage =
                                        String(senderId) ===
                                        String(currentUserId);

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

                                                <div
                                                    className={`mt-1 flex items-center justify-end gap-2 text-xs ${isOwnMessage
                                                            ? "text-blue-100"
                                                            : "text-gray-500"
                                                        }`}
                                                >
                                                    <span>
                                                        {new Date(
                                                            message.createdAt
                                                        ).toLocaleTimeString(
                                                            [],
                                                            {
                                                                hour: "2-digit",
                                                                minute: "2-digit",
                                                            }
                                                        )}
                                                    </span>

                                                    {isOwnMessage && (
                                                        <span>
                                                            {getMessageStatus(
                                                                message
                                                            )}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </>
                )}
            </div>

            <MessageComposer
                onSend={sendTextMessage}
                disabled={isLoading || Boolean(error)}
            />
        </div>
    );
};

export default MessageHistory;
