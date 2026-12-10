import { useState } from "react";

function createClientMessageId() {
    return crypto.randomUUID();
}

export default function MessageComposer({ onSend, disabled = false }) {
    const [content, setContent] = useState("");
    const [pendingMessage, setPendingMessage] = useState(null);
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState("");

    const submitMessage = async (message) => {
        setIsSending(true);
        setError("");

        try {
            await onSend(message);

            setContent("");
            setPendingMessage(null);
        } catch (err) {
            setError(
                err?.response?.data?.message ||
                err?.message ||
                "Message could not be sent. Please try again."
            );
        } finally {
            setIsSending(false);
        }
    };

    const handleSend = async (event) => {
        event.preventDefault();

        if (disabled || isSending || pendingMessage) return;

        const trimmedContent = content.trim();

        if (!trimmedContent) return;

        const message = {
            content: trimmedContent,
            clientMessageId: createClientMessageId(),
        };

        setPendingMessage(message);
        await submitMessage(message);
    };

    const handleRetry = async () => {
        if (!pendingMessage || isSending || disabled) return;

        // Reuse the original content and ID for this retry.
        await submitMessage(pendingMessage);
    };

    const handleDiscard = () => {
        if (isSending) return;

        setPendingMessage(null);
        setContent("");
        setError("");
    };

    return (
        <div className="border-t border-gray-200 bg-white p-3">
            {error && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                    <span>{error}</span>

                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={handleRetry}
                            disabled={isSending || disabled}
                            className="font-medium underline disabled:opacity-50"
                        >
                            Retry
                        </button>

                        <button
                            type="button"
                            onClick={handleDiscard}
                            disabled={isSending}
                            className="font-medium underline disabled:opacity-50"
                        >
                            Discard
                        </button>
                    </div>
                </div>
            )}

            <form onSubmit={handleSend} className="flex items-end gap-2">
                <textarea
                    value={pendingMessage ? pendingMessage.content : content}
                    onChange={(event) => setContent(event.target.value)}
                    placeholder="Write a message..."
                    rows={1}
                    disabled={
                        disabled ||
                        Boolean(pendingMessage) ||
                        isSending
                    }
                    className="min-h-11 max-h-32 flex-1 resize-y rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-gray-100"
                    onKeyDown={(event) => {
                        if (
                            event.key === "Enter" &&
                            !event.shiftKey &&
                            !event.nativeEvent.isComposing
                        ) {
                            event.preventDefault();
                            event.currentTarget.form.requestSubmit();
                        }
                    }}
                />

                <button
                    type="submit"
                    disabled={
                        disabled ||
                        isSending ||
                        Boolean(pendingMessage) ||
                        !content.trim()
                    }
                    className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {isSending ? "Sending..." : "Send"}
                </button>
            </form>

            <p className="mt-1 text-xs text-gray-500">
                Press Enter to send. Shift + Enter for a new line.
            </p>
        </div>
    );
}
