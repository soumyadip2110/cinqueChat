import multer from "multer";
import { TextDecoder } from "node:util";

import ApiError from "../utils/ApiError.js";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

// Existing formats that have a dedicated binary/content signature check.
const allowedMimeTypes = new Set([
    // Images
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",

    // Documents
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",

    // Archives
    "application/zip",
    "application/x-zip-compressed",
]);

// Text-based developer files.
const allowedTextExtensions = new Set([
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

// MIME types reported by browsers and operating systems for text files.
const allowedTextMimeTypes = new Set([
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

const getFileExtension = (originalName = "") => {
    const normalizedName = originalName.toLowerCase();
    const lastDotIndex = normalizedName.lastIndexOf(".");

    if (lastDotIndex < 0) return "";

    // Also handles dotfiles such as .gitignore.
    return normalizedName.slice(lastDotIndex);
};

const isAllowedTextFile = (file) => {
    const extension = getFileExtension(file.originalname);

    return (
        allowedTextExtensions.has(extension) &&
        allowedTextMimeTypes.has(file.mimetype)
    );
};

const hasBytesAtStart = (buffer, signature) => {
    return (
        buffer.length >= signature.length &&
        buffer.subarray(0, signature.length).equals(signature)
    );
};

const hasZipSignature = (buffer) => {
    const signatures = [
        Buffer.from([0x50, 0x4b, 0x03, 0x04]),
        Buffer.from([0x50, 0x4b, 0x05, 0x06]),
        Buffer.from([0x50, 0x4b, 0x07, 0x08]),
    ];

    return signatures.some((signature) =>
        hasBytesAtStart(buffer, signature)
    );
};

const isValidTextFile = (buffer) => {
    try {
        const decoder = new TextDecoder("utf-8", { fatal: true });
        const text = decoder.decode(buffer);

        // Reject null bytes and unexpected binary control characters.
        return !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(
            text
        );
    } catch {
        return false;
    }
};

const hasValidFileSignature = (file) => {
    const { buffer, mimetype } = file;

    if (!buffer || buffer.length === 0) {
        return false;
    }

    switch (mimetype) {
        case "image/jpeg":
            return (
                buffer.length >= 3 &&
                buffer[0] === 0xff &&
                buffer[1] === 0xd8 &&
                buffer[2] === 0xff
            );

        case "image/png":
            return hasBytesAtStart(
                buffer,
                Buffer.from([
                    0x89, 0x50, 0x4e, 0x47,
                    0x0d, 0x0a, 0x1a, 0x0a,
                ])
            );

        case "image/gif":
            return (
                hasBytesAtStart(buffer, Buffer.from("GIF87a")) ||
                hasBytesAtStart(buffer, Buffer.from("GIF89a"))
            );

        case "image/webp":
            return (
                buffer.length >= 12 &&
                buffer.toString("ascii", 0, 4) === "RIFF" &&
                buffer.toString("ascii", 8, 12) === "WEBP"
            );

        case "application/pdf":
            return hasBytesAtStart(buffer, Buffer.from("%PDF-"));

        case "application/zip":
        case "application/x-zip-compressed":
        case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
        case "application/vnd.openxmlformats-officedocument.presentationml.presentation":
            // ZIP containers are used by ZIP and modern Office formats.
            return hasZipSignature(buffer);

        case "application/msword":
        case "application/vnd.ms-excel":
        case "application/vnd.ms-powerpoint":
            // Legacy Microsoft Office OLE compound-file signature.
            return hasBytesAtStart(
                buffer,
                Buffer.from([
                    0xd0, 0xcf, 0x11, 0xe0,
                    0xa1, 0xb1, 0x1a, 0xe1,
                ])
            );

        default:
            // Text files require an explicit extension + MIME pairing
            // and valid UTF-8 content.
            return isAllowedTextFile(file) && isValidTextFile(buffer);
    }
};

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1,
    },

    fileFilter: (req, file, callback) => {
        const isPlainTextMimeType =
            file.mimetype === "text/plain" ||
            file.mimetype === "text/csv";

        const isAllowed =
            (allowedMimeTypes.has(file.mimetype) && !isPlainTextMimeType) ||
            isAllowedTextFile(file);

        if (!isAllowed) {
            return callback(
                new ApiError(
                    400,
                    "This file type is not supported."
                )
            );
        }

        callback(null, true);
    },
});

const uploadAttachment = (req, res, next) => {
    upload.single("file")(req, res, (error) => {
        if (error instanceof multer.MulterError) {
            if (error.code === "LIMIT_FILE_SIZE") {
                return next(
                    new ApiError(
                        413,
                        "File size must not exceed 10 MB."
                    )
                );
            }

            return next(
                new ApiError(
                    400,
                    "Unable to process the uploaded file."
                )
            );
        }

        if (error) {
            return next(error);
        }

        if (!req.file) {
            return next(
                new ApiError(400, "Please select a file to upload.")
            );
        }

        if (!hasValidFileSignature(req.file)) {
            return next(
                new ApiError(
                    400,
                    "The file content does not match its declared file type."
                )
            );
        }

        next();
    });
};

export default uploadAttachment;
