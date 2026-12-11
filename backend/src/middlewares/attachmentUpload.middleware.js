import multer from "multer";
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

        next();
    });
};

export default uploadAttachment;
