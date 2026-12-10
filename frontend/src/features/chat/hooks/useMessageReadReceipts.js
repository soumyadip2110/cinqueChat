import { useEffect, useRef, useState } from "react";
import { markMessageRead } from "../../../api/message.api";

export const useMessageReadReceipts = ({
    messages,
    conversationId,
    currentUserId,
}) => {
    const [deliveryStatusesByMessage, setDeliveryStatusesByMessage] =
        useState({});

    const inFlightIds = useRef(new Set());
    const acknowledgedIds = useRef(new Set());

    const [visibilityVersion, setVisibilityVersion] = useState(0);

    // Retry eligible acknowledgements when the user returns to the tab.
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                setVisibilityVersion((current) => current + 1);
            }
        };

        document.addEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        return () => {
            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange
            );
        };
    }, []);

    useEffect(() => {
        if (
            !conversationId ||
            !currentUserId ||
            document.visibilityState !== "visible"
        ) {
            return;
        }

        const acknowledgeRead = async (message) => {
            const messageId = message._id;

            if (
                !messageId ||
                inFlightIds.current.has(messageId) ||
                acknowledgedIds.current.has(messageId)
            ) {
                return;
            }

            inFlightIds.current.add(messageId);

            try {
                const updatedMessage = await markMessageRead(messageId);

                acknowledgedIds.current.add(messageId);

                setDeliveryStatusesByMessage((current) => ({
                    ...current,
                    [messageId]: updatedMessage.deliveryStatuses,
                }));
            } catch (error) {
                // A later visibility change or message update can retry it.
            } finally {
                inFlightIds.current.delete(messageId);
            }
        };

        messages.forEach((message) => {
            const senderId =
                message.sender?._id || message.sender;

            // Only acknowledge messages received from another user.
            if (String(senderId) === String(currentUserId)) {
                return;
            }

            const currentUserDelivery = message.deliveryStatuses?.find(
                (item) =>
                    String(item.user?._id || item.user) ===
                    String(currentUserId)
            );

            if (!currentUserDelivery || currentUserDelivery.status === "read") {
                return;
            }

            acknowledgeRead(message);
        });
    }, [
        messages,
        conversationId,
        currentUserId,
        visibilityVersion,
    ]);

    return { deliveryStatusesByMessage };
};
