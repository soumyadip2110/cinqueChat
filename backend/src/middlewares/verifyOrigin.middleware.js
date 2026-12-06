import ApiError from "../utils/ApiError.js";

const verifyOrigin = (req, res, next) => {
    const origin = req.get("origin");

    const allowedOrigin =
        process.env.CLIENT_URL || "http://localhost:5173";

    if (origin && origin !== new URL(allowedOrigin).origin) {
        return next(
            new ApiError(403, "Request origin not allowed")
        );
    }

    next();
};

export default verifyOrigin;