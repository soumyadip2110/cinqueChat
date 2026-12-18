import { rateLimit } from "express-rate-limit";

const createRateLimiter = (limit, message) => {
    return rateLimit({
        windowMs: 15 * 60 * 1000,

        limit,

        standardHeaders: true,
        legacyHeaders: false,

        handler: (req, res) => {
            return res.status(429).json({
                success: false,
                message,
            });
        },
    });
};

export const registerLimiter = createRateLimiter(
    5,
    "Too many registration attempts. Please try again after 15 minutes."
);

export const loginLimiter = createRateLimiter(
    10,
    "Too many login attempts. Please try again after 15 minutes."
);

export const refreshLimiter = createRateLimiter(
    200,
    "Too many refresh attempts. Please try again later."
);

export const attachmentUploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,

    keyGenerator: (req) => req.user._id.toString(),

    standardHeaders: true,
    legacyHeaders: false,

    handler: (req, res) => {
        return res.status(429).json({
            success: false,
            message:
                "Too many attachment uploads. Please try again after 15 minutes.",
        });
    },
});
