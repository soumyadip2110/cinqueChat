import { useCallback, useEffect, useRef, useState } from "react";

import { getConversationMessages, sendMessage, uploadConversationAttachment } from "../../../api/message.api.js";

const PAGE_SIZE = 50;

export const useConversationMessages = (conversationId) => {
    const [messages, setMessages] = useState([]);

    // Start in loading state so the initial scroll waits for API data.
    const [isLoading, setIsLoading] = useState(true);

    const [isLoadingOlder, setIsLoadingOlder] = useState(false);
    const [error, setError] = useState("");
    const [olderError, setOlderError] = useState("");
    const [hasMore, setHasMore] = useState(false);
    const [nextCursor, setNextCursor] = useState(null);

    // Ignore responses belonging to a previously selected conversation.
    const requestVersion = useRef(0);

    const fetchLatestMessages = useCallback(async () => {
        if (!conversationId) return;

        const version = ++requestVersion.current;

        setMessages([]);
        setHasMore(false);
        setNextCursor(null);
        setError("");
        setOlderError("");
        setIsLoading(true);

        try {
            const data = await getConversationMessages(conversationId, {
                limit: PAGE_SIZE,
            });

            if (version !== requestVersion.current) return;

            // Backend returns newest-first; display oldest-first.
            setMessages([...data.messages].reverse());
            setHasMore(data.hasMore);
            setNextCursor(data.nextCursor);
        } catch (err) {
            if (version !== requestVersion.current) return;

            setError(
                err.response?.data?.message ||
                "Failed to load messages. Please try again."
            );
        } finally {
            if (version === requestVersion.current) {
                setIsLoading(false);
            }
        }
    }, [conversationId]);

    useEffect(() => {
        fetchLatestMessages();

        return () => {
            requestVersion.current += 1;
        };
    }, [fetchLatestMessages]);

    const loadOlderMessages = async () => {
        if (!conversationId || !hasMore || !nextCursor || isLoadingOlder) {
            return false;
        }

        const version = requestVersion.current;

        setIsLoadingOlder(true);
        setOlderError("");

        try {
            const data = await getConversationMessages(conversationId, {
                limit: PAGE_SIZE,
                before: nextCursor,
            });

            if (version !== requestVersion.current) return false;

            const olderMessages = [...data.messages].reverse();

            setMessages((currentMessages) => {
                const existingIds = new Set(
                    currentMessages.map((message) => message._id)
                );

                const uniqueOlderMessages = olderMessages.filter(
                    (message) => !existingIds.has(message._id)
                );

                return [...uniqueOlderMessages, ...currentMessages];
            });

            setHasMore(data.hasMore);
            setNextCursor(data.nextCursor);

            return true;
        } catch (err) {
            if (version !== requestVersion.current) return false;

            setOlderError(
                err.response?.data?.message ||
                "Failed to load older messages."
            );

            return false;
        } finally {
            if (version === requestVersion.current) {
                setIsLoadingOlder(false);
            }
        }
    };

    // Add a newly sent message only if it is not already in this history.
    const appendUniqueMessage = useCallback((sentMessage, version) => {
        if (version !== requestVersion.current) {
            return;
        }

        setMessages((currentMessages) => {
            const alreadyExists = currentMessages.some(
                (message) =>
                    message._id === sentMessage._id ||
                    (
                        message.clientMessageId &&
                        message.clientMessageId ===
                        sentMessage.clientMessageId
                    )
            );

            if (alreadyExists) {
                return currentMessages;
            }

            return [...currentMessages, sentMessage];
        });
    }, []);

    const sendTextMessage = useCallback(
        async ({ content, clientMessageId }) => {
            if (!conversationId) {
                throw new Error("No conversation is selected.");
            }

            const version = requestVersion.current;

            const sentMessage = await sendMessage({
                conversationId,
                content,
                clientMessageId,
            });

            appendUniqueMessage(sentMessage, version);

            return sentMessage;
        },
        [conversationId, appendUniqueMessage]
    );

    const sendAttachmentMessage = useCallback(
        async ({ file, clientMessageId, onUploadProgress }) => {
            if (!conversationId) {
                throw new Error("No conversation is selected.");
            }

            if (!file) {
                throw new Error("Please select a file to upload.");
            }

            const version = requestVersion.current;

            const sentMessage = await uploadConversationAttachment({
                conversationId,
                file,
                clientMessageId,
                onUploadProgress,
            });

            appendUniqueMessage(sentMessage, version);

            return sentMessage;
        },
        [conversationId, appendUniqueMessage]
    );

    return {
        messages,
        isLoading,
        isLoadingOlder,
        error,
        olderError,
        hasMore,
        fetchLatestMessages,
        loadOlderMessages,
        sendTextMessage,
        sendAttachmentMessage,
    };
};
