import { useEffect, useRef, useState } from "react";
import { FileText, LoaderCircle, Paperclip, Send, X } from "lucide-react";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_FILE_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/zip",
    "application/x-zip-compressed",
]);

// Additional source-code, documentation, and configuration formats.
const ALLOWED_TEXT_EXTENSIONS = new Set([
    // Source code
    ".js", ".jsx", ".ts", ".tsx", ".py", ".java",
    ".c", ".cpp", ".h", ".hpp", ".cs", ".go", ".rs", ".php",

    // Web and structured data
    ".html", ".htm", ".css", ".scss", ".json", ".xml",
    ".yaml", ".yml", ".graphql", ".gql",

    // Documentation, queries, scripts, and configuration
    ".md", ".mdx", ".sql", ".sh", ".bash", ".bat", ".cmd",
    ".toml", ".ini", ".conf", ".config", ".properties",
    ".vue", ".svelte", ".txt", ".csv",

    // Common dotfiles (actual .env and credential/key files are excluded)
    ".gitignore", ".dockerignore", ".editorconfig",
]);

const ALLOWED_TEXT_MIME_TYPES = new Set([
    "text/plain",
    "text/csv",
    "text/html",
    "text/css",
    "text/xml",
    "text/markdown",
    "text/javascript",
    "text/yaml",
    "text/x-markdown",
    "text/x-python",
    "text/x-shellscript",
    "text/x-sql",
    "text/x-c",
    "text/x-c++",
    "text/x-java-source",
    "text/x-chdr",
    "text/x-csrc",
    "text/x-c++src",
    "text/x-c++hdr",
    "video/mp2t",
    "application/x-httpd-php",
    "application/octet-stream",
    "application/json",
    "application/xml",
    "application/javascript",
    "application/x-javascript",
    "application/yaml",
    "application/x-yaml",
    "application/sql",
    "application/x-sh",
    "application/toml",
]);

const ACCEPTED_FILE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "application/pdf",
    "text/plain",
    ".csv",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".ppt",
    ".pptx",
    ".zip",
    ...ALLOWED_TEXT_EXTENSIONS,
].join(",");

const getFileExtension = (fileName = "") => {
    const normalizedName = fileName.toLowerCase();
    const lastDotIndex = normalizedName.lastIndexOf(".");

    return lastDotIndex < 0 ? "" : normalizedName.slice(lastDotIndex);
};

function createClientMessageId() {
    return crypto.randomUUID();
}

function formatFileSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MessageComposer({
    onSend,
    onSendAttachment,
    disabled = false,
}) {
    const [content, setContent] = useState("");
    const [pendingMessage, setPendingMessage] = useState(null);
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState("");

    const [selectedAttachment, setSelectedAttachment] = useState(null);
    const [attachmentError, setAttachmentError] = useState("");
    const [uploadProgress, setUploadProgress] = useState(0);
    const [previewUrl, setPreviewUrl] = useState("");

    const textareaRef = useRef(null);
    const fileInputRef = useRef(null);

    const selectedFile = selectedAttachment?.file;
    const isSelectedImage = selectedFile?.type.startsWith("image/");

    useEffect(() => {
        if (!selectedFile || !isSelectedImage) {
            setPreviewUrl("");
            return undefined;
        }

        const objectUrl = URL.createObjectURL(selectedFile);
        setPreviewUrl(objectUrl);

        return () => {
            URL.revokeObjectURL(objectUrl);
        };
    }, [selectedFile, isSelectedImage]);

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

        if (disabled || isSending || pendingMessage || selectedAttachment) {
            return;
        }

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

    const handleSelectFile = (event) => {
        const file = event.target.files?.[0];

        // Allow selecting the same file again after discarding it.
        event.target.value = "";

        if (!file) return;

        if (file.size === 0) {
            setAttachmentError("The selected file is empty.");
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            setAttachmentError("File size must not exceed 10 MB.");
            return;
        }

        const isPlainTextMimeType =
            file.type === "text/plain" || file.type === "text/csv";

        const isAllowedMimeType =
            ALLOWED_FILE_TYPES.has(file.type) && !isPlainTextMimeType;

        const isAllowedTextFile =
            ALLOWED_TEXT_EXTENSIONS.has(getFileExtension(file.name)) &&
            (!file.type || ALLOWED_TEXT_MIME_TYPES.has(file.type));

        if (!isAllowedMimeType && !isAllowedTextFile) {
            setAttachmentError("This file type is not supported.");
            return;
        }

        setAttachmentError("");
        setUploadProgress(0);

        setSelectedAttachment({
            file,
            clientMessageId: createClientMessageId(),
        });
    };

    const handleSendAttachment = async () => {
        if (
            !selectedAttachment ||
            !onSendAttachment ||
            isSending ||
            disabled
        ) {
            return;
        }

        setIsSending(true);
        setAttachmentError("");
        setUploadProgress(0);

        try {
            await onSendAttachment({
                file: selectedAttachment.file,
                clientMessageId: selectedAttachment.clientMessageId,
                onUploadProgress: setUploadProgress,
            });

            setSelectedAttachment(null);
            setUploadProgress(0);

            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }

            textareaRef.current?.focus();
        } catch (err) {
            setAttachmentError(
                err?.response?.data?.message ||
                err?.message ||
                "File could not be uploaded. Please try again."
            );
        } finally {
            setIsSending(false);
        }
    };

    const handleRetryAttachment = () => {
        // The same File object and clientMessageId are reused.
        handleSendAttachment();
    };

    const handleDiscardAttachment = () => {
        if (isSending) return;

        setSelectedAttachment(null);
        setAttachmentError("");
        setUploadProgress(0);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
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
        Boolean(selectedAttachment) ||
        !content.trim();

    const canSelectAttachment =
        !disabled &&
        !isSending &&
        !pendingMessage &&
        !selectedAttachment &&
        Boolean(onSendAttachment);

    return (
        <div className="shrink-0 border-t border-slate-200 bg-white px-3 py-3 sm:px-5 sm:py-4">

            {/* Failed text-message notice */}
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

            {/* Selected attachment preview */}
            {selectedAttachment && (
                <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-start gap-3">
                        {isSelectedImage && previewUrl ? (
                            <img
                                src={previewUrl}
                                alt="Selected attachment preview"
                                className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                            />
                        ) : (
                            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500">
                                <FileText size={30} />
                            </div>
                        )}

                        <div className="min-w-0 flex-1">
                            <p className="break-all text-sm font-semibold text-slate-800">
                                {selectedFile.name}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                                {formatFileSize(selectedFile.size)}
                            </p>

                            {isSending && (
                                <div className="mt-3">
                                    <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
                                        <span>Uploading...</span>
                                        <span>{uploadProgress}%</span>
                                    </div>

                                    <div
                                        className="h-1.5 overflow-hidden rounded-full bg-slate-200"
                                        role="progressbar"
                                        aria-label="Attachment upload progress"
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        aria-valuenow={uploadProgress}
                                    >
                                        <div
                                            className="h-full rounded-full bg-blue-600 transition-all"
                                            style={{
                                                width: `${uploadProgress}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                            )}

                            {attachmentError && !isSending && (
                                <p className="mt-2 break-words text-xs text-red-600">
                                    {attachmentError}
                                </p>
                            )}
                        </div>

                        {!isSending && (
                            <button
                                type="button"
                                onClick={handleDiscardAttachment}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
                                aria-label="Remove selected attachment"
                                title="Remove attachment"
                            >
                                <X size={17} />
                            </button>
                        )}
                    </div>

                    {!isSending && (
                        <div className="mt-3 flex justify-end gap-2">
                            {attachmentError ? (
                                <button
                                    type="button"
                                    onClick={handleRetryAttachment}
                                    disabled={disabled}
                                    className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                                >
                                    Retry upload
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleSendAttachment}
                                    disabled={disabled}
                                    className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <Send size={14} />
                                    Send file
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Attachment selection error */}
            {!selectedAttachment && attachmentError && (
                <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
                    {attachmentError}
                </p>
            )}

            {/* Composer form */}
            <form
                onSubmit={handleSend}
                className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 transition focus-within:border-blue-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-50"
            >
                <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_FILE_TYPES}
                    onChange={handleSelectFile}
                    disabled={!canSelectAttachment}
                    className="hidden"
                    aria-label="Choose an attachment"
                />

                <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={!canSelectAttachment}
                    aria-label="Attach a file"
                    title="Attach a file"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-200 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <Paperclip size={19} />
                </button>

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
                        Boolean(selectedAttachment) ||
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
                    {selectedAttachment
                        ? "Review the attachment before sending"
                        : "Enter to send · Shift + Enter for a new line"}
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
