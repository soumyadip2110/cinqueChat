import { Router } from "express";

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

import {
    registerSchema,
    loginSchema,
} from "../validations/auth.validation.js";

const router = Router();

router.post(
    "/register",
    verifyOrigin,
    registerLimiter,
    validate(registerSchema),
    registerUser
);

router.post(
    "/login",
    verifyOrigin,
    loginLimiter,
    validate(loginSchema),
    loginUser
);

router.post(
    "/refresh-access-token",
    verifyOrigin,
    refreshLimiter,
    refreshAccessToken
);

router.post(
    "/logout",
    verifyOrigin,
    logoutUser
);

export default router;
