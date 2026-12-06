import { Router } from "express";
import { z } from "zod";

import {
    registerUser,
    loginUser,
    refreshAccessToken,
    logoutUser,
} from "../controllers/auth.controller.js";

import validate from "../middlewares/validate.middleware.js";
import verifyOrigin from "../middlewares/verifyOrigin.middleware.js";

import {
    registerLimiter,
    loginLimiter,
    refreshLimiter,
} from "../middlewares/rateLimit.middleware.js";

const router = Router();


// Password validation shared by registration and login.
const passwordSchema = z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .refine(
        (value) => Buffer.byteLength(value, "utf8") <= 72,
        "Password is too long"
    );


// REGISTER VALIDATION
const registerSchema = z.object({
    username: z
        .string()
        .trim()
        .min(3, "Username must contain at least 3 characters")
        .max(24, "Username cannot exceed 24 characters")
        .regex(
            /^[a-zA-Z0-9_]+$/,
            "Username can contain only letters, numbers, and underscores"
        )
        .transform((value) => value.toLowerCase()),

    email: z
        .string()
        .trim()
        .email("Enter a valid email address")
        .transform((value) => value.toLowerCase()),

    password: passwordSchema,
});


// LOGIN VALIDATION
const loginSchema = z.object({
    email: z
        .string()
        .trim()
        .email("Enter a valid email address")
        .transform((value) => value.toLowerCase()),

    password: passwordSchema,
});


// REGISTER
router.post(
    "/register",
    verifyOrigin,
    registerLimiter,
    validate(registerSchema),
    registerUser
);


// LOGIN
router.post(
    "/login",
    verifyOrigin,
    loginLimiter,
    validate(loginSchema),
    loginUser
);


// REFRESH ACCESS TOKEN
router.post(
    "/refresh-access-token",
    verifyOrigin,
    refreshLimiter,
    refreshAccessToken
);


// LOGOUT
router.post(
    "/logout",
    verifyOrigin,
    logoutUser
);

export default router;