import { useCallback, useEffect, useRef, useState } from "react";
import { getConversationMessages } from "../../../api/message.api";

const PAGE_SIZE = 50;

export const useConversationMessages = (conversationId) => {
    const [messages, setMessages] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingOlder, setIsLoadingOlder] = useState(false);
    const [error, setError] = useState("");
    const [olderError, setOlderError] = useState("");
    const [hasMore, setHasMore] = useState(false);
    const [nextCursor, setNextCursor] = useState(null);

    // Helps ignore responses belonging to a previously selected conversation.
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

            // The backend returns newest-first. The UI displays oldest-first.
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

            // Older pages also arrive newest-first, so reverse before prepending.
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

    return {
        messages,
        isLoading,
        isLoadingOlder,
        error,
        olderError,
        hasMore,
        fetchLatestMessages,
        loadOlderMessages,
    };
};
