import multer from "multer";
import { TextDecoder } from "node:util";

import ApiError from "../utils/ApiError.js";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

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

        case "text/plain":
        case "text/csv":
            return isValidTextFile(buffer);

        default:
            return false;
    }
};

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1,
    },

    fileFilter: (req, file, callback) => {
        if (!allowedMimeTypes.has(file.mimetype)) {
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
