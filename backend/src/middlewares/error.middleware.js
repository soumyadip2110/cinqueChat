import ApiError from "../utils/ApiError.js";

export const notFound = (req, res, next) => {
    next(
        new ApiError(
            404,
            `Route not found: ${req.originalUrl}`
        )
    );
};

export const errorHandler = (err, req, res, next) => {
    const statusCode = err.statusCode || 500;

    const message =
        statusCode === 500 &&
            process.env.NODE_ENV === "production"
            ? "Internal server error"
            : err.message || "Something went wrong";

    res.status(statusCode).json({
        success: false,
        message,
        errors: err.errors || [],

        ...(process.env.NODE_ENV !== "production" && {
            stack: err.stack,
        }),
    });
};