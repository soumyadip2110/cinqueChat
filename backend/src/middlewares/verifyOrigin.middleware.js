import ApiError from "../utils/ApiError.js";

const verifyOrigin = (req, res, next) => {
    const origin = req.get("origin");

    const allowedOrigin = new URL(
        process.env.CLIENT_URL || "http://localhost:5173"
    ).origin;

    // Reject requests without an Origin header.
    if (!origin) {
        return next(
            new ApiError(403, "Request origin is required.")
        );
    }

    // Reject requests from untrusted origins.
    if (origin !== allowedOrigin) {
        return next(
            new ApiError(403, "Request origin not allowed.")
        );
    }

    next();
};

export default verifyOrigin;
