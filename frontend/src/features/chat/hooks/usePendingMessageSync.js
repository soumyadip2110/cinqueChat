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

    // Share an acknowledgement request if the same message is received
    // through both Socket.IO and pending-message synchronization.
    const deliveryRequestsRef = useRef(new Map());
    const acknowledgedDeliveryIdsRef = useRef(new Set());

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

    // Acknowledge a message received by this user.
    // Accepts either a message object or a message ID.
    const acknowledgeDelivery = useCallback(
        async (messageOrId) => {
            const messageId =
                typeof messageOrId === "string"
                    ? messageOrId
                    : messageOrId?._id;

            if (!messageId) return false;

            if (acknowledgedDeliveryIdsRef.current.has(messageId)) {
                return true;
            }

            const existingRequest =
                deliveryRequestsRef.current.get(messageId);

            if (existingRequest) {
                return existingRequest;
            }

            const request = (async () => {
                try {
                    const updatedMessage = await markMessageDelivered(
                        messageId
                    );

                    acknowledgedDeliveryIdsRef.current.add(messageId);

                    updateSyncedDeliveryStatus(
                        messageId,
                        updatedMessage.deliveryStatuses
                    );

                    setFailedDeliveryIds((current) =>
                        current.filter((id) => id !== messageId)
                    );

                    return true;
                } catch {
                    setFailedDeliveryIds((current) =>
                        current.includes(messageId)
                            ? current
                            : [...current, messageId]
                    );

                    return false;
                } finally {
                    deliveryRequestsRef.current.delete(messageId);
                }
            })();

            deliveryRequestsRef.current.set(messageId, request);

            return request;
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

                // Keep received messages in application state before
                // acknowledging their delivery.
                addSyncedMessages(pageMessages);

                // The same acknowledgement function is also used
                // for messages received through Socket.IO.
                await Promise.all(
                    pageMessages.map(acknowledgeDelivery)
                );

                hasMore = data.hasMore;
                after = data.nextCursor;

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

        await Promise.all(
            failedDeliveryIds.map(acknowledgeDelivery)
        );
    }, [failedDeliveryIds, acknowledgeDelivery]);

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

        // Used by the Socket.IO message listener too.
        acknowledgeReceivedMessage: acknowledgeDelivery,
    };
};
