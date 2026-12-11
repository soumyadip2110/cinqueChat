import { useEffect, useMemo, useState } from "react";
import { Check, LoaderCircle, Plus, RefreshCw, Search, Send, Users, X } from "lucide-react";

import { searchUsers } from "../../../../api/user.api";
import { useBulkMessages } from "../../hooks/useBulkMessages";

const MAX_RECIPIENTS = 50;

const getInitials = (name = "") =>
    name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || "")
        .join("");

const BulkMessageComposer = ({ currentUserId, onClose }) => {
    const [query, setQuery] = useState("");
    const [users, setUsers] = useState([]);
    const [recipients, setRecipients] = useState([]);
    const [content, setContent] = useState("");
    const [isSearching, setIsSearching] = useState(false);
    const [searchError, setSearchError] = useState("");

    const {
        batch,
        isSending,
        error,
        sendNewBatch,
        retryFailed,
        resetBatch,
    } = useBulkMessages();

    const isBatchStarted = Boolean(batch);

    useEffect(() => {
        const trimmedQuery = query.trim();

        setUsers([]);
        setSearchError("");

        if (trimmedQuery.length < 2 || isBatchStarted) {
            setIsSearching(false);
            return;
        }

        const controller = new AbortController();

        const timeoutId = setTimeout(async () => {
            setIsSearching(true);

            try {
                const results = await searchUsers(
                    trimmedQuery,
                    controller.signal
                );

                if (!controller.signal.aborted) {
                    setUsers(
                        results.filter(
                            (searchedUser) =>
                                String(searchedUser._id) !==
                                String(currentUserId)
                        )
                    );
                }
            } catch (requestError) {
                if (!controller.signal.aborted) {
                    setSearchError(
                        requestError.response?.data?.message ||
                        "Unable to search users. Please try again."
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsSearching(false);
                }
            }
        }, 300);

        return () => {
            clearTimeout(timeoutId);
            controller.abort();
        };
    }, [query, currentUserId, isBatchStarted]);

    const selectedIds = useMemo(
        () => new Set(recipients.map((recipient) => String(recipient._id))),
        [recipients]
    );

    const resultsByRecipient = useMemo(
        () =>
            new Map(
                (batch?.results || []).map((result) => [
                    String(result.recipientId),
                    result,
                ])
            ),
        [batch]
    );

    const addRecipient = (searchedUser) => {
        if (
            isBatchStarted ||
            recipients.length >= MAX_RECIPIENTS ||
            selectedIds.has(String(searchedUser._id))
        ) {
            return;
        }

        setRecipients((current) => [...current, searchedUser]);
    };

    const removeRecipient = (recipientId) => {
        if (isBatchStarted) return;

        setRecipients((current) =>
            current.filter(
                (recipient) =>
                    String(recipient._id) !== String(recipientId)
            )
        );
    };

    const handleSend = async (event) => {
        event.preventDefault();

        if (!recipients.length || !content.trim() || isSending) return;

        await sendNewBatch({
            recipients,
            content: content.trim(),
        });
    };

    const handleNewBatch = () => {
        resetBatch();
        setRecipients([]);
        setContent("");
        setQuery("");
        setUsers([]);
        setSearchError("");
    };

    const retryableCount = (batch?.results || []).filter(
        (result) =>
            result.status === "failed" ||
            result.status === "unknown"
    ).length;

    const getResultLabel = (status) => {
        if (status === "sent") return "Sent";
        if (status === "failed") return "Failed";
        if (status === "unknown") return "Not confirmed";
        return "Pending";
    };

    const getResultStyle = (status) => {
        if (status === "sent") {
            return "bg-green-50 text-green-700";
        }

        if (status === "failed" || status === "unknown") {
            return "bg-red-50 text-red-700";
        }

        return "bg-slate-100 text-slate-600";
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-message-title"
        >
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                {/* Header */}
                <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                            <Users size={20} />
                        </div>

                        <div>
                            <h2
                                id="bulk-message-title"
                                className="text-base font-bold text-slate-900"
                            >
                                New bulk message
                            </h2>
                            <p className="text-xs text-slate-500">
                                Send one message to multiple people
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSending}
                        aria-label="Close bulk message composer"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                    >
                        <X size={19} />
                    </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    {!isBatchStarted ? (
                        <form onSubmit={handleSend} className="space-y-5">
                            {/* Recipient search */}
                            <div>
                                <label
                                    htmlFor="bulk-recipient-search"
                                    className="mb-2 block text-sm font-semibold text-slate-700"
                                >
                                    Recipients
                                </label>

                                <div className="relative">
                                    <Search
                                        size={17}
                                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                    />

                                    <input
                                        id="bulk-recipient-search"
                                        type="text"
                                        value={query}
                                        onChange={(event) =>
                                            setQuery(event.target.value)
                                        }
                                        placeholder="Search by username or email..."
                                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
                                    />
                                </div>

                                <div className="mt-2 flex items-center justify-between">
                                    <p className="text-xs text-slate-400">
                                        Select up to {MAX_RECIPIENTS} recipients.
                                    </p>
                                    <p className="text-xs font-medium text-slate-500">
                                        {recipients.length}/{MAX_RECIPIENTS}
                                    </p>
                                </div>

                                {isSearching && (
                                    <div className="flex items-center gap-2 py-4 text-sm text-slate-500">
                                        <LoaderCircle
                                            size={16}
                                            className="animate-spin"
                                        />
                                        Searching...
                                    </div>
                                )}

                                {searchError && (
                                    <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                                        {searchError}
                                    </p>
                                )}

                                {!isSearching &&
                                    !searchError &&
                                    query.trim().length >= 2 &&
                                    users.length === 0 && (
                                        <p className="py-4 text-center text-sm text-slate-400">
                                            No users found.
                                        </p>
                                    )}

                                {users.length > 0 && (
                                    <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-100 p-2">
                                        {users.map((searchedUser) => {
                                            const isSelected = selectedIds.has(
                                                String(searchedUser._id)
                                            );

                                            const isDisabled =
                                                isSelected ||
                                                recipients.length >= MAX_RECIPIENTS;

                                            return (
                                                <button
                                                    key={searchedUser._id}
                                                    type="button"
                                                    onClick={() =>
                                                        addRecipient(searchedUser)
                                                    }
                                                    disabled={isDisabled}
                                                    className="flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                                                        {getInitials(
                                                            searchedUser.username
                                                        )}
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate text-sm font-semibold text-slate-800">
                                                            {searchedUser.username}
                                                        </p>
                                                        <p className="truncate text-xs text-slate-500">
                                                            {searchedUser.email}
                                                        </p>
                                                    </div>

                                                    {isSelected ? (
                                                        <Check
                                                            size={17}
                                                            className="text-blue-600"
                                                        />
                                                    ) : (
                                                        <Plus
                                                            size={17}
                                                            className="text-slate-400"
                                                        />
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Selected recipients */}
                            <div>
                                <p className="mb-2 text-sm font-semibold text-slate-700">
                                    Selected recipients
                                </p>

                                {recipients.length === 0 ? (
                                    <p className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-400">
                                        Search and select people to receive this message.
                                    </p>
                                ) : (
                                    <div className="flex flex-wrap gap-2">
                                        {recipients.map((recipient) => (
                                            <span
                                                key={recipient._id}
                                                className="inline-flex max-w-full items-center gap-2 rounded-full bg-blue-50 py-1.5 pl-3 pr-2 text-sm font-medium text-blue-700"
                                            >
                                                <span className="max-w-40 truncate">
                                                    {recipient.username}
                                                </span>

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        removeRecipient(recipient._id)
                                                    }
                                                    aria-label={`Remove ${recipient.username}`}
                                                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition hover:bg-blue-100"
                                                >
                                                    <X size={13} />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Message */}
                            <div>
                                <label
                                    htmlFor="bulk-message-content"
                                    className="mb-2 block text-sm font-semibold text-slate-700"
                                >
                                    Message
                                </label>

                                <textarea
                                    id="bulk-message-content"
                                    value={content}
                                    onChange={(event) =>
                                        setContent(event.target.value)
                                    }
                                    maxLength={5000}
                                    rows={5}
                                    placeholder="Write your message..."
                                    className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
                                />

                                <p className="mt-1 text-right text-xs text-slate-400">
                                    {content.length}/5000
                                </p>
                            </div>

                            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={
                                        !recipients.length ||
                                        !content.trim() ||
                                        isSending
                                    }
                                    className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <Send size={16} />
                                    Send to {recipients.length || ""}{" "}
                                    {recipients.length === 1
                                        ? "recipient"
                                        : "recipients"}
                                </button>
                            </div>
                        </form>
                    ) : (
                        <div className="space-y-5">
                            <div className="rounded-xl bg-slate-50 p-4">
                                <div className="flex items-center justify-between gap-3">
                                    <p className="text-sm font-semibold text-slate-800">
                                        Sending results
                                    </p>

                                    {isSending && (
                                        <span className="flex items-center gap-2 text-xs font-medium text-blue-600">
                                            <LoaderCircle
                                                size={14}
                                                className="animate-spin"
                                            />
                                            Sending...
                                        </span>
                                    )}
                                </div>

                                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
                                    {batch.content}
                                </p>

                                <div className="mt-4 flex flex-wrap gap-4 text-xs">
                                    <span className="font-medium text-green-700">
                                        {batch.successCount} sent
                                    </span>
                                    <span className="font-medium text-red-600">
                                        {batch.failureCount} need attention
                                    </span>
                                </div>
                            </div>

                            {error && (
                                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                                    {error}
                                </p>
                            )}

                            <div className="space-y-2">
                                {batch.recipients.map((recipient) => {
                                    const result = resultsByRecipient.get(
                                        String(recipient._id)
                                    );

                                    const status = result?.status || "pending";

                                    return (
                                        <div
                                            key={recipient._id}
                                            className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"
                                        >
                                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                                                {getInitials(recipient.username)}
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-semibold text-slate-800">
                                                    {recipient.username}
                                                </p>
                                                {typeof result?.message === "string" && (
                                                    <p className="mt-0.5 text-xs text-slate-400">
                                                        {result.message}
                                                    </p>
                                                )}
                                            </div>

                                            <span
                                                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${getResultStyle(status)}`}
                                            >
                                                {getResultLabel(status)}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                                <button
                                    type="button"
                                    onClick={handleNewBatch}
                                    disabled={isSending}
                                    className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                                >
                                    New bulk message
                                </button>

                                {retryableCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={retryFailed}
                                        disabled={isSending}
                                        className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <RefreshCw size={15} />
                                        Retry {retryableCount} failed
                                    </button>
                                )}

                                {retryableCount === 0 && !isSending && (
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                                    >
                                        Done
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default BulkMessageComposer;
