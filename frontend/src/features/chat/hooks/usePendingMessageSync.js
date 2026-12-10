import { useCallback, useEffect, useRef, useState } from "react";

import { syncPendingMessages as fetchPendingMessages, markMessageDelivered } from "../../../api/message.api";

const PAGE_SIZE = 50;

const getConversationId = (message) => {
    return message.conversationId?._id || message.conversationId;
};

export const usePendingMessageSync = () => {
    const [messagesByConversation, setMessagesByConversation] = useState({});
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncError, setSyncError] = useState("");
    const [failedDeliveryIds, setFailedDeliveryIds] = useState([]);

    // Prevent overlapping sync requests.
    const isSyncingRef = useRef(false);

    const addSyncedMessages = useCallback((incomingMessages) => {
        setMessagesByConversation((current) => {
            const updated = { ...current };

            incomingMessages.forEach((message) => {
                const conversationId = getConversationId(message);

                if (!conversationId) return;

                const key = String(conversationId);
                const existingMessages = updated[key] || [];

                const alreadyExists = existingMessages.some(
                    (item) => item._id === message._id
                );

                if (!alreadyExists) {
                    updated[key] = [...existingMessages, message];
                }
            });

            return updated;
        });
    }, []);

    const updateSyncedDeliveryStatus = useCallback(
        (messageId, deliveryStatuses) => {
            setMessagesByConversation((current) => {
                const updated = { ...current };

                Object.keys(updated).forEach((conversationId) => {
                    updated[conversationId] = updated[conversationId].map(
                        (message) =>
                            message._id === messageId
                                ? { ...message, deliveryStatuses }
                                : message
                    );
                });

                return updated;
            });
        },
        []
    );

    const acknowledgeDelivery = useCallback(
        async (message) => {
            try {
                const updatedMessage = await markMessageDelivered(
                    message._id
                );

                updateSyncedDeliveryStatus(
                    message._id,
                    updatedMessage.deliveryStatuses
                );

                setFailedDeliveryIds((current) =>
                    current.filter((id) => id !== message._id)
                );

                return true;
            } catch {
                setFailedDeliveryIds((current) =>
                    current.includes(message._id)
                        ? current
                        : [...current, message._id]
                );

                return false;
            }
        },
        [updateSyncedDeliveryStatus]
    );

    const syncNow = useCallback(async () => {
        if (isSyncingRef.current) return;

        isSyncingRef.current = true;
        setIsSyncing(true);
        setSyncError("");

        let after;

        try {
            let hasMore = true;

            while (hasMore) {
                const data = await fetchPendingMessages({
                    limit: PAGE_SIZE,
                    ...(after && { after }),
                });

                const pageMessages = data.messages || [];

                // Keep the received messages in application state before
                // acknowledging their delivery.
                addSyncedMessages(pageMessages);

                // Acknowledge each received message independently.
                await Promise.all(
                    pageMessages.map((message) =>
                        acknowledgeDelivery(message)
                    )
                );

                hasMore = data.hasMore;
                after = data.nextCursor;

                // Protect against an invalid cursor causing an endless loop.
                if (hasMore && !after) {
                    throw new Error(
                        "Message sync returned an invalid pagination cursor."
                    );
                }
            }
        } catch (err) {
            setSyncError(
                err.response?.data?.message ||
                err.message ||
                "Unable to synchronize pending messages."
            );
        } finally {
            isSyncingRef.current = false;
            setIsSyncing(false);
        }
    }, [addSyncedMessages, acknowledgeDelivery]);

    const retryFailedDeliveries = useCallback(async () => {
        if (failedDeliveryIds.length === 0) return;

        const results = await Promise.all(
            failedDeliveryIds.map(async (messageId) => {
                try {
                    const updatedMessage = await markMessageDelivered(
                        messageId
                    );

                    updateSyncedDeliveryStatus(
                        messageId,
                        updatedMessage.deliveryStatuses
                    );

                    return { messageId, success: true };
                } catch {
                    return { messageId, success: false };
                }
            })
        );

        const successfulIds = results
            .filter((result) => result.success)
            .map((result) => result.messageId);

        setFailedDeliveryIds((current) =>
            current.filter((id) => !successfulIds.includes(id))
        );
    }, [failedDeliveryIds, updateSyncedDeliveryStatus]);

    useEffect(() => {
        syncNow();

        const handleOnline = () => {
            syncNow();
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                syncNow();
            }
        };

        window.addEventListener("online", handleOnline);
        document.addEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        return () => {
            window.removeEventListener("online", handleOnline);
            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange
            );
        };
    }, [syncNow]);

    return {
        messagesByConversation,
        isSyncing,
        syncError,
        syncNow,
        failedDeliveryIds,
        retryFailedDeliveries,
    };
};
