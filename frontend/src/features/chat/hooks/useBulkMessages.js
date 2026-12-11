import { useCallback, useState } from "react";
import { sendBulkMessages } from "../../../api/message.api";

const createClientMessageId = () => crypto.randomUUID();

const getErrorMessage = (error) =>
    error.response?.data?.message ||
    error.message ||
    "Unable to send bulk message. Please retry.";

export const useBulkMessages = () => {
    const [batch, setBatch] = useState(null);
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState("");

    const sendToRecipients = useCallback(
        async ({ recipientIds, content, clientMessageId, previousResults = [] }) => {
            setIsSending(true);
            setError("");

            try {
                const response = await sendBulkMessages({
                    recipientIds,
                    content,
                    clientMessageId,
                });

                const returnedResults = response.results || [];

                const previousResultsById = new Map(
                    previousResults.map((result) => [
                        String(result.recipientId),
                        result,
                    ])
                );

                returnedResults.forEach((result) => {
                    previousResultsById.set(
                        String(result.recipientId),
                        result
                    );
                });

                const updatedResults = [...previousResultsById.values()];

                setBatch((currentBatch) => ({
                    ...currentBatch,
                    results: updatedResults,
                    successCount: updatedResults.filter(
                        (result) => result.status === "sent"
                    ).length,
                    failureCount: updatedResults.filter(
                        (result) => result.status !== "sent"
                    ).length,
                }));

                return response;
            } catch (requestError) {
                const message = getErrorMessage(requestError);
                setError(message);

                // The request may have reached the server even if the
                // response was lost. Preserve the original batch ID.
                setBatch((currentBatch) => {
                    if (!currentBatch) return currentBatch;

                    const knownResults = new Map(
                        currentBatch.results.map((result) => [
                            String(result.recipientId),
                            result,
                        ])
                    );

                    recipientIds.forEach((recipientId) => {
                        const key = String(recipientId);

                        if (!knownResults.has(key)) {
                            knownResults.set(key, {
                                recipientId: key,
                                status: "unknown",
                                message:
                                    "The result could not be confirmed. Retry safely.",
                            });
                        }
                    });

                    const updatedResults = [...knownResults.values()];

                    return {
                        ...currentBatch,
                        results: updatedResults,
                        successCount: updatedResults.filter(
                            (result) => result.status === "sent"
                        ).length,
                        failureCount: updatedResults.filter(
                            (result) => result.status !== "sent"
                        ).length,
                    };
                });

                return null;
            } finally {
                setIsSending(false);
            }
        },
        []
    );

    const sendNewBatch = useCallback(
        async ({ recipients, content }) => {
            if (!recipients.length || !content.trim() || isSending) {
                return;
            }

            const clientMessageId = createClientMessageId();

            const newBatch = {
                clientMessageId,
                content,
                recipients,
                results: [],
                successCount: 0,
                failureCount: 0,
            };

            setBatch(newBatch);
            setError("");

            await sendToRecipients({
                recipientIds: recipients.map((recipient) => recipient._id),
                content: content.trim(),
                clientMessageId,
            });
        },
        [isSending, sendToRecipients]
    );

    const retryFailed = useCallback(async () => {
        if (!batch || isSending) return;

        const retryableResults = batch.results.filter(
            (result) =>
                result.status === "failed" ||
                result.status === "unknown"
        );

        const recipientIds = retryableResults.map(
            (result) => String(result.recipientId)
        );

        if (!recipientIds.length) return;

        await sendToRecipients({
            recipientIds,
            content: batch.content,
            clientMessageId: batch.clientMessageId,
            previousResults: batch.results,
        });
    }, [batch, isSending, sendToRecipients]);

    const resetBatch = useCallback(() => {
        if (isSending) return;

        setBatch(null);
        setError("");
    }, [isSending]);

    return {
        batch,
        isSending,
        error,
        sendNewBatch,
        retryFailed,
        resetBatch,
    };
};
