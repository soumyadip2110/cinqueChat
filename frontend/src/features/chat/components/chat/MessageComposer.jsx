import { useRef, useState } from "react";
import { LoaderCircle, Send, X } from "lucide-react";

function createClientMessageId() {
    return crypto.randomUUID();
}

export default function MessageComposer({
    onSend,
    disabled = false,
}) {
    const [content, setContent] = useState("");
    const [pendingMessage, setPendingMessage] = useState(null);
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState("");

    const textareaRef = useRef(null);

    const resizeTextarea = (element) => {
        if (!element) return;

        element.style.height = "auto";
        element.style.height = `${Math.min(element.scrollHeight, 144)}px`;
    };

    const submitMessage = async (message) => {
        setIsSending(true);
        setError("");

        try {
            await onSend(message);

            setContent("");
            setPendingMessage(null);

            if (textareaRef.current) {
                textareaRef.current.style.height = "auto";
                textareaRef.current.focus();
            }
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

        // Keep the original message and ID if sending fails.
        setPendingMessage(message);

        await submitMessage(message);
    };

    const handleRetry = async () => {
        if (!pendingMessage || isSending || disabled) return;

        // Reuse the same content and clientMessageId for idempotency.
        await submitMessage(pendingMessage);
    };

    const handleDiscard = () => {
        if (isSending) return;

        setPendingMessage(null);
        setContent("");
        setError("");

        if (textareaRef.current) {
            textareaRef.current.style.height = "auto";
            textareaRef.current.focus();
        }
    };

    const handleChange = (event) => {
        setContent(event.target.value);
        resizeTextarea(event.target);
    };

    const handleKeyDown = (event) => {
        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
        ) {
            event.preventDefault();
            event.currentTarget.form.requestSubmit();
        }
    };

    const displayedContent = pendingMessage
        ? pendingMessage.content
        : content;

    const isSubmitDisabled =
        disabled ||
        isSending ||
        Boolean(pendingMessage) ||
        !content.trim();

    return (
        <div className="shrink-0 border-t border-slate-200 bg-white px-3 py-3 sm:px-5 sm:py-4">

            {/* Failed message notice */}
            {error && pendingMessage && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-3 py-3">
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-red-700">
                            Message not sent
                        </p>
                        <p className="mt-0.5 break-words text-xs leading-5 text-red-600">
                            {error}
                        </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                        <button
                            type="button"
                            onClick={handleRetry}
                            disabled={isSending || disabled}
                            className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isSending ? "Retrying..." : "Retry"}
                        </button>

                        <button
                            type="button"
                            onClick={handleDiscard}
                            disabled={isSending}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-red-500 transition hover:bg-red-100 disabled:opacity-50"
                            aria-label="Discard failed message"
                            title="Discard message"
                        >
                            <X size={17} />
                        </button>
                    </div>
                </div>
            )}

            {/* Composer form */}
            <form
                onSubmit={handleSend}
                className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 transition focus-within:border-blue-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-50"
            >
                <textarea
                    ref={textareaRef}
                    value={displayedContent}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    onInput={(event) =>
                        resizeTextarea(event.currentTarget)
                    }
                    placeholder={
                        disabled
                            ? "Messages are unavailable right now..."
                            : "Write a message..."
                    }
                    rows={1}
                    disabled={
                        disabled ||
                        Boolean(pendingMessage) ||
                        isSending
                    }
                    aria-label="Write a message"
                    className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-6 text-slate-800 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                />

                <button
                    type="submit"
                    disabled={isSubmitDisabled}
                    aria-label="Send message"
                    title="Send message"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                    {isSending ? (
                        <LoaderCircle
                            size={18}
                            className="animate-spin"
                        />
                    ) : (
                        <Send size={17} />
                    )}
                </button>
            </form>

            <div className="mt-2 flex items-center justify-between px-1">
                <p className="text-[11px] text-slate-400">
                    Enter to send · Shift + Enter for a new line
                </p>

                {pendingMessage && !error && (
                    <p className="text-[11px] font-medium text-slate-500">
                        Sending message...
                    </p>
                )}
            </div>
        </div>
    );
}
