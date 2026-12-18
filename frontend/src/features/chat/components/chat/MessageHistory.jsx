import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { ArrowDown, Check, CheckCheck, Download, FileText, LoaderCircle, RefreshCw, Maximize2, X } from "lucide-react";

import { getConversationAttachmentUrl } from "../../../../api/message.api.js";

import { useConversationMessages } from "../../hooks/useConversationMessages.js";
import { useMessageReadReceipts } from "../../hooks/useMessageReadReceipts.js";

import MessageComposer from "./MessageComposer.jsx";

const BOTTOM_THRESHOLD = 100;

const formatMessageTime = (date) => {
    return new Date(date).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
    });
};

const formatMessageDate = (date) => {
    const messageDate = new Date(date);
    const today = new Date();
    const yesterday = new Date();

    yesterday.setDate(today.getDate() - 1);

    const isSameDay = (first, second) =>
        first.getFullYear() === second.getFullYear() &&
        first.getMonth() === second.getMonth() &&
        first.getDate() === second.getDate();

    if (isSameDay(messageDate, today)) return "Today";
    if (isSameDay(messageDate, yesterday)) return "Yesterday";

    return messageDate.toLocaleDateString([], {
        day: "numeric",
        month: "long",
        year:
            (
                messageDate.getFullYear() !== today.getFullYear()
            )
                ? "numeric"
                : undefined,
    });
};

const formatFileSize = (bytes) => {
    if (!bytes || bytes < 0) return "";

    if (bytes < 1024) return `${bytes} B`;

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const isNearBottom = (container) => {
    if (!container) return true;

    return (
        container.scrollHeight -
        container.scrollTop -
        container.clientHeight
    ) <= BOTTOM_THRESHOLD;
};

// Loads an image through the authenticated, short-lived delivery URL.
const MessageImage = ({
    messageId,
    attachment,
    attachmentIndex,
    onMediaLoad,
}) => {
    const [imageUrl, setImageUrl] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState("");

    const loadImage = useCallback(async () => {
        setIsLoading(true);
        setError("");

        try {
            const data = await getConversationAttachmentUrl({
                messageId,
                attachmentIndex,
                download: false,
            });

            setImageUrl(data.url);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to load this image."
            );
        } finally {
            setIsLoading(false);
        }
    }, [messageId, attachmentIndex]);

    useEffect(() => {
        loadImage();
    }, [loadImage]);

    useEffect(() => {
        if (!isFullscreen) return;

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                setIsFullscreen(false);
            }
        };

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isFullscreen]);

    const handleImageError = () => {
        setImageUrl("");
        setError("Image could not be displayed.");
    };

    const handleDownload = async () => {
        if (isDownloading) return;

        setIsDownloading(true);
        setDownloadError("");

        let objectUrl;

        try {
            const data = await getConversationAttachmentUrl({
                messageId,
                attachmentIndex,
                download: true,
            });

            const response = await fetch(data.url);

            if (!response.ok) {
                throw new Error("Image download failed.");
            }

            const blob = await response.blob();
            objectUrl = URL.createObjectURL(blob);

            const link = document.createElement("a");
            link.href = objectUrl;
            link.download =
                data.fileName ||
                attachment.originalName ||
                "image";

            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (err) {
            setDownloadError(
                err.response?.data?.message ||
                err.message ||
                "Unable to download image."
            );
        } finally {
            if (objectUrl) {
                setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
            }

            setIsDownloading(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex h-40 w-52 items-center justify-center rounded-xl bg-slate-100">
                <LoaderCircle
                    size={22}
                    className="animate-spin text-slate-400"
                />
            </div>
        );
    }

    if (error || !imageUrl) {
        return (
            <div className="flex w-52 flex-col items-center gap-2 rounded-xl bg-slate-100 px-4 py-5 text-center">
                <p className="text-xs text-slate-600">
                    {error || "Image unavailable"}
                </p>

                <button
                    type="button"
                    onClick={loadImage}
                    className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                    <RefreshCw size={13} />
                    Retry
                </button>
            </div>
        );
    }

    return (
        <>
            {/* Chat image preview */}
            <div className="group relative w-fit max-w-full">
                <button
                    type="button"
                    onClick={() => setIsFullscreen(true)}
                    aria-label="View image fullscreen"
                    className="relative block cursor-zoom-in overflow-hidden rounded-xl"
                >
                    <img
                        src={imageUrl}
                        alt={attachment.originalName || "Shared image"}
                        loading="lazy"
                        onLoad={onMediaLoad}
                        onError={handleImageError}
                        className="max-h-80 max-w-full rounded-xl object-contain"
                    />

                    <span className="absolute bottom-2 right-2 rounded-lg bg-black/60 p-2 text-white opacity-0 transition group-hover:opacity-100">
                        <Maximize2 size={17} />
                    </span>
                </button>
            </div>

            {/* Fullscreen image viewer */}
            {isFullscreen && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4"
                    onClick={() => setIsFullscreen(false)}
                >
                    {/* Toolbar */}
                    <div
                        className="absolute right-4 top-4 z-10 flex items-center gap-3"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={handleDownload}
                            disabled={isDownloading}
                            aria-label="Download image"
                            title="Download image"
                            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-50"
                        >
                            {isDownloading ? (
                                <LoaderCircle
                                    size={21}
                                    className="animate-spin"
                                />
                            ) : (
                                <Download size={21} />
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => setIsFullscreen(false)}
                            aria-label="Close fullscreen viewer"
                            title="Close"
                            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
                        >
                            <X size={23} />
                        </button>
                    </div>

                    {/* Image */}
                    <img
                        src={imageUrl}
                        alt={attachment.originalName || "Shared image"}
                        onClick={(event) => event.stopPropagation()}
                        className="max-h-full max-w-full select-none object-contain"
                    />

                    {downloadError && (
                        <p className="absolute bottom-5 rounded-lg bg-red-600 px-4 py-2 text-sm text-white">
                            {downloadError}
                        </p>
                    )}
                </div>
            )}
        </>
    );
};

// Displays a file card and obtains a signed URL only when downloaded.
const MessageFile = ({ messageId, attachment, attachmentIndex, isOwnMessage }) => {
    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState("");

    const handleDownload = async () => {
        if (isDownloading) return;

        setIsDownloading(true);
        setDownloadError("");

        let objectUrl;

        try {
            const data = await getConversationAttachmentUrl({
                messageId,
                attachmentIndex,
                download: true,
            });

            const response = await fetch(data.url);

            if (!response.ok) {
                throw new Error("File download failed.");
            }

            const blob = await response.blob();
            objectUrl = URL.createObjectURL(blob);

            const link = document.createElement("a");
            link.href = objectUrl;
            link.download =
                data.fileName ||
                attachment.originalName ||
                "file";

            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (err) {
            setDownloadError(
                err.response?.data?.message ||
                err.message ||
                "Download could not be started."
            );
        } finally {
            if (objectUrl) {
                setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
            }

            setIsDownloading(false);
        }
    };

    return (
        <div
            className={`flex min-w-0 items-center gap-3 rounded-xl p-3 ${isOwnMessage
                ? "bg-blue-500"
                : "bg-slate-50"
                }`}
        >
            <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${isOwnMessage
                    ? "bg-blue-400 text-white"
                    : "bg-white text-slate-500"
                    }`}
            >
                <FileText size={21} />
            </div>

            <div className="min-w-0 flex-1">
                <p
                    className={`break-all text-xs font-semibold ${isOwnMessage
                        ? "text-white"
                        : "text-slate-800"
                        }`}
                >
                    {attachment.originalName || "Shared file"}
                </p>

                {attachment.size > 0 && (
                    <p
                        className={`mt-1 text-[11px] ${isOwnMessage
                            ? "text-blue-100"
                            : "text-slate-500"
                            }`}
                    >
                        {formatFileSize(attachment.size)}
                    </p>
                )}

                {downloadError && (
                    <p className="mt-1 text-[11px] text-red-200">
                        {downloadError}
                    </p>
                )}
            </div>

            <button
                type="button"
                onClick={handleDownload}
                disabled={isDownloading}
                aria-label={`Download ${attachment.originalName || "file"}`}
                title="Download file"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-50 ${isOwnMessage
                    ? "text-white hover:bg-blue-400"
                    : "text-slate-600 hover:bg-slate-200"
                    }`}
            >
                {isDownloading ? (
                    <LoaderCircle
                        size={17}
                        className="animate-spin"
                    />
                ) : (
                    <Download size={17} />
                )}
            </button>
        </div>
    );
};

const MessageAttachments = ({ message, isOwnMessage, onMediaLoad }) => {
    if (!message.attachments?.length) return null;

    return (
        <div className="mt-2 flex max-w-full flex-col gap-2">
            {message.attachments.map((attachment, index) => {
                if (attachment.resourceType === "image") {
                    return (
                        <MessageImage
                            key={`${message._id}-${index}`}
                            messageId={message._id}
                            attachment={attachment}
                            attachmentIndex={index}
                            onMediaLoad={onMediaLoad}
                        />
                    );
                }

                return (
                    <MessageFile
                        key={`${message._id}-${index}`}
                        messageId={message._id}
                        attachment={attachment}
                        attachmentIndex={index}
                        isOwnMessage={isOwnMessage}
                    />
                );
            })}
        </div>
    );
};

const MessageHistory = ({ conversationId, currentUserId, recipientId, syncedMessages = [] }) => {
    const {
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
    } = useConversationMessages(conversationId);

    const messagesContainerRef = useRef(null);
    const shouldScrollToBottom = useRef(true);
    const previousScrollPosition = useRef(null);
    const wasNearBottom = useRef(true);
    const previousConversationId = useRef(conversationId);

    const [showScrollToBottom, setShowScrollToBottom] = useState(false);

    // Reset scroll tracking when the conversation changes.
    if (previousConversationId.current !== conversationId) {
        previousConversationId.current = conversationId;
        shouldScrollToBottom.current = true;
        previousScrollPosition.current = null;
        wasNearBottom.current = true;
    }

    // Merge API history with messages received through pending sync.
    const displayedMessages = useMemo(() => {
        const messageMap = new Map();

        messages.forEach((message) => {
            messageMap.set(message._id, message);
        });

        syncedMessages.forEach((message) => {
            const existing = messageMap.get(message._id);

            messageMap.set(message._id, {
                ...existing,
                ...message,
                sender: message.sender?.username
                    ? message.sender
                    : existing?.sender || message.sender,
            });
        });

        return Array.from(messageMap.values()).sort((a, b) => {
            const dateDifference =
                new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime();

            if (dateDifference !== 0) {
                return dateDifference;
            }

            return String(a._id).localeCompare(String(b._id));
        });
    }, [messages, syncedMessages]);

    // Mark incoming messages as read when this conversation is visible.
    const { deliveryStatusesByMessage } = useMessageReadReceipts({
        messages: displayedMessages,
        conversationId,
        currentUserId,
    });

    // Scroll to bottom when appropriate, or preserve position when
    // older messages are prepended.
    useLayoutEffect(() => {
        const container = messagesContainerRef.current;

        if (!container || isLoading) return;

        if (shouldScrollToBottom.current) {
            container.scrollTop = container.scrollHeight;
            shouldScrollToBottom.current = false;
            wasNearBottom.current = true;
            setShowScrollToBottom(false);
            return;
        }

        if (previousScrollPosition.current) {
            const { height, top } = previousScrollPosition.current;

            container.scrollTop =
                top + (container.scrollHeight - height);

            previousScrollPosition.current = null;
            return;
        }

        if (wasNearBottom.current) {
            container.scrollTop = container.scrollHeight;
            setShowScrollToBottom(false);
        } else {
            setShowScrollToBottom(!isNearBottom(container));
        }
    }, [displayedMessages, isLoading]);

    const handleMediaLoad = () => {
        const container = messagesContainerRef.current;

        if (container && wasNearBottom.current) {
            container.scrollTop = container.scrollHeight;
        }
    };

    const handleScroll = () => {
        const container = messagesContainerRef.current;

        if (!container) return;

        wasNearBottom.current = isNearBottom(container);
        setShowScrollToBottom(!wasNearBottom.current);
    };

    const handleScrollToBottom = () => {
        const container = messagesContainerRef.current;

        if (!container) return;

        container.scrollTo({
            top: container.scrollHeight,
            behavior: "smooth",
        });

        wasNearBottom.current = true;
        setShowScrollToBottom(false);
    };

    const handleLoadOlder = async () => {
        const container = messagesContainerRef.current;

        if (!container || isLoadingOlder) return;

        previousScrollPosition.current = {
            height: container.scrollHeight,
            top: container.scrollTop,
        };

        const loaded = await loadOlderMessages();

        if (!loaded) {
            previousScrollPosition.current = null;
        }
    };

    const getMessageStatus = (message) => {
        if (!recipientId) return "sent";

        const statuses =
            deliveryStatusesByMessage[message._id] ||
            message.deliveryStatuses ||
            [];

        const recipientDelivery = statuses.find(
            (item) =>
                String(item.user?._id || item.user) ===
                String(recipientId)
        );

        if (recipientDelivery?.status === "read") return "read";
        if (recipientDelivery?.status === "delivered") return "delivered";

        return "sent";
    };

    return (
        <div className="relative flex min-h-0 flex-1 flex-col">

            {/* Message list */}
            <div
                ref={messagesContainerRef}
                onScroll={handleScroll}
                className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-5"
            >
                {isLoading ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3">
                        <RefreshCw
                            size={22}
                            className="animate-spin text-blue-500"
                        />
                        <p className="text-sm text-slate-500">
                            Loading messages...
                        </p>
                    </div>
                ) : error ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                        <p className="text-sm text-red-600">{error}</p>

                        <button
                            type="button"
                            onClick={fetchLatestMessages}
                            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                        >
                            Try again
                        </button>
                    </div>
                ) : displayedMessages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-5 text-center">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm ring-1 ring-slate-200">
                            👋
                        </div>

                        <h3 className="mt-4 text-base font-semibold text-slate-800">
                            Start a conversation
                        </h3>

                        <p className="mt-1 max-w-xs text-sm leading-6 text-slate-500">
                            Send your first message and start chatting.
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Load older messages */}
                        {hasMore && (
                            <div className="mb-6 flex flex-col items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleLoadOlder}
                                    disabled={isLoadingOlder}
                                    className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {isLoadingOlder && (
                                        <RefreshCw
                                            size={13}
                                            className="animate-spin"
                                        />
                                    )}

                                    {isLoadingOlder
                                        ? "Loading older messages..."
                                        : "Load older messages"}
                                </button>

                                {olderError && (
                                    <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-red-600">
                                        <span>{olderError}</span>

                                        <button
                                            type="button"
                                            onClick={handleLoadOlder}
                                            className="font-semibold underline"
                                        >
                                            Retry
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Messages */}
                        <div className="flex flex-col gap-3">
                            {displayedMessages.map((message, index) => {
                                const senderId =
                                    message.sender?._id || message.sender;

                                const isOwnMessage =
                                    String(senderId) ===
                                    String(currentUserId);

                                const previousMessage =
                                    displayedMessages[index - 1];

                                const showDateSeparator =
                                    !previousMessage ||
                                    new Date(message.createdAt).toDateString() !==
                                    new Date(
                                        previousMessage.createdAt
                                    ).toDateString();

                                const status = isOwnMessage
                                    ? getMessageStatus(message)
                                    : null;

                                return (
                                    <div key={message._id}>
                                        {/* Date separator */}
                                        {showDateSeparator && (
                                            <div className="my-5 flex items-center justify-center">
                                                <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-500 shadow-sm">
                                                    {formatMessageDate(
                                                        message.createdAt
                                                    )}
                                                </span>
                                            </div>
                                        )}

                                        {/* Message bubble */}
                                        <div
                                            className={`flex ${isOwnMessage
                                                ? "justify-end"
                                                : "justify-start"
                                                }`}
                                        >
                                            <div
                                                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 shadow-sm sm:max-w-[75%] ${isOwnMessage
                                                    ? "rounded-br-md bg-blue-600 text-white"
                                                    : "rounded-bl-md border border-slate-200 bg-white text-slate-800"
                                                    }`}
                                            >
                                                {message.content && (
                                                    <p className="whitespace-pre-wrap break-words text-sm leading-6">
                                                        {message.content}
                                                    </p>
                                                )}

                                                <MessageAttachments
                                                    message={message}
                                                    isOwnMessage={isOwnMessage}
                                                    onMediaLoad={handleMediaLoad}
                                                />

                                                <div
                                                    className={`mt-1.5 flex items-center justify-end gap-1.5 text-[10px] ${isOwnMessage
                                                        ? "text-blue-100"
                                                        : "text-slate-400"
                                                        }`}
                                                >
                                                    <span>
                                                        {formatMessageTime(
                                                            message.createdAt
                                                        )}
                                                    </span>

                                                    {isOwnMessage && (
                                                        <span
                                                            className="flex items-center"
                                                            title={
                                                                status === "read"
                                                                    ? "Read"
                                                                    : status === "delivered"
                                                                        ? "Delivered"
                                                                        : "Sent"
                                                            }
                                                            role="img"
                                                            aria-label={
                                                                status === "read"
                                                                    ? "Message read"
                                                                    : status === "delivered"
                                                                        ? "Message delivered"
                                                                        : "Message sent"
                                                            }
                                                        >
                                                            {status === "read" ? (
                                                                <CheckCheck
                                                                    size={15}
                                                                    className="text-yellow-300"
                                                                />
                                                            ) : status === "delivered" ? (
                                                                <CheckCheck
                                                                    size={15}
                                                                    className="text-slate-200"
                                                                />
                                                            ) : (
                                                                <Check
                                                                    size={15}
                                                                    className="text-slate-200"
                                                                />
                                                            )}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )}
            </div>

            {/* Scroll to latest button */}
            {showScrollToBottom && !isLoading && !error && (
                <button
                    type="button"
                    onClick={handleScrollToBottom}
                    aria-label="Scroll to latest messages"
                    title="Scroll to latest messages"
                    className="absolute bottom-24 right-5 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg transition hover:bg-blue-50 hover:text-blue-600"
                >
                    <ArrowDown size={19} />
                </button>
            )}

            {/* Composer */}
            <MessageComposer
                onSend={sendTextMessage}
                onSendAttachment={sendAttachmentMessage}
                disabled={isLoading || Boolean(error)}
            />
        </div>
    );
};

export default MessageHistory;
