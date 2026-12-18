import { useEffect, useState } from "react";

export const useChatSocketEvents = ({
    socket,
    currentUserId,
    acknowledgeReceivedMessage,
    setConversations,
    setSelectedConversation,
}) => {
    const [socketMessagesByConversation, setSocketMessagesByConversation] = useState({});

    useEffect(() => {
        if (!socket) return;

        const handleNewMessage = ({ message } = {}) => {
            if (!message?._id) return;

            const conversationId = String(
                message.conversationId?._id ||
                message.conversationId
            );

            if (!conversationId || conversationId === "undefined") return;

            // A message received from another sender must be acknowledged
            // even when its conversation is not currently open.
            const senderId = message.sender?._id || message.sender;

            if (
                currentUserId &&
                senderId &&
                String(senderId) !== String(currentUserId)
            ) {
                acknowledgeReceivedMessage?.(message);
            }

            setSocketMessagesByConversation((current) => {
                const existing = current[conversationId] || [];

                const messageIndex = existing.findIndex(
                    (item) => item._id === message._id
                );

                const updated = [...existing];

                if (messageIndex >= 0) {
                    updated[messageIndex] = {
                        ...updated[messageIndex],
                        ...message,
                    };
                } else {
                    updated.push(message);
                }

                return {
                    ...current,
                    [conversationId]: updated,
                };
            });
        };

        const handleMessageStatus = ({
            messageId,
            conversationId,
            deliveryStatuses,
        } = {}) => {
            if (!messageId || !conversationId || !deliveryStatuses) return;

            const key = String(conversationId);

            // Store a partial message update. MessageHistory merges it
            // with the complete message already loaded from REST.
            setSocketMessagesByConversation((current) => {
                const existing = current[key] || [];

                const messageIndex = existing.findIndex(
                    (item) => item._id === messageId
                );

                const updated = [...existing];

                const statusUpdate = {
                    _id: messageId,
                    deliveryStatuses,
                };

                if (messageIndex >= 0) {
                    updated[messageIndex] = {
                        ...updated[messageIndex],
                        ...statusUpdate,
                    };
                } else {
                    updated.push(statusUpdate);
                }

                return {
                    ...current,
                    [key]: updated,
                };
            });
        };

        const handleConversationUpdated = ({ conversation } = {}) => {
            if (!conversation?._id) return;

            setConversations((current) => {
                const updated = [
                    conversation,
                    ...current.filter(
                        (item) => item._id !== conversation._id
                    ),
                ];

                return updated.sort(
                    (a, b) =>
                        new Date(b.updatedAt).getTime() -
                        new Date(a.updatedAt).getTime()
                );
            });

            setSelectedConversation((current) =>
                current?._id === conversation._id
                    ? conversation
                    : current
            );
        };

        socket.on("message:new", handleNewMessage);
        socket.on("message:status", handleMessageStatus);
        socket.on("conversation:updated", handleConversationUpdated);

        return () => {
            socket.off("message:new", handleNewMessage);
            socket.off("message:status", handleMessageStatus);
            socket.off("conversation:updated", handleConversationUpdated);
        };
    }, [
        socket,
        currentUserId,
        acknowledgeReceivedMessage,
        setConversations,
        setSelectedConversation,
    ]);

    return socketMessagesByConversation;
};
