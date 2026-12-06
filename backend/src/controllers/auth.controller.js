import bcrypt from "bcryptjs";

import User from "../models/user.model.js";
import Session from "../models/session.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

import {
    generateAccessToken,
    generateRefreshToken,
    hashRefreshToken,
} from "../utils/generateTokens.js";

import {
    cookieOptions,
    refreshCookieName,
} from "../utils/cookieOptions.js";

const REFRESH_TOKEN_EXPIRES_DAYS = Number(
    process.env.REFRESH_TOKEN_EXPIRY_DAYS || 7
);

const REFRESH_TOKEN_MAX_AGE =
    REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000;


// Create a new session and return its raw refresh token.
const createSession = async (userId) => {
    const refreshToken = generateRefreshToken();

    const expiresAt = new Date(
        Date.now() + REFRESH_TOKEN_MAX_AGE
    );

    await Session.create({
        userId,
        refreshTokenHash: hashRefreshToken(refreshToken),
        expiresAt,
    });

    return refreshToken;
};


// Set refresh token as HttpOnly cookie.
const setRefreshCookie = (res, refreshToken) => {
    res.cookie(refreshCookieName, refreshToken, {
        ...cookieOptions,
        maxAge: REFRESH_TOKEN_MAX_AGE,
    });
};


// Clear refresh token cookie.
const clearRefreshCookie = (res) => {
    res.clearCookie(refreshCookieName, cookieOptions);
};


// Return only safe user details.
const getSafeUser = (user) => ({
    _id: user._id,
    username: user.username,
    email: user.email,
    createdAt: user.createdAt,
});


// REGISTER USER
// POST /api/v1/auth/register

export const registerUser = asyncHandler(async (req, res) => {
    const { username, email, password } = req.body;

    const existingUser = await User.findOne({
        $or: [
            { email },
            { username },
        ],
    });

    if (existingUser) {
        throw new ApiError(
            409,
            existingUser.email === email
                ? "Email is already registered"
                : "Username is already taken"
        );
    }

    let newUser;

    try {
        newUser = await User.create({
            username,
            email,
            password,
        });
    } catch (error) {
        // Handles duplicate-key race conditions.
        if (error.code === 11000) {
            throw new ApiError(
                409,
                "Email or username is already taken"
            );
        }

        throw error;
    }

    const refreshToken = await createSession(newUser._id);

    const accessToken = generateAccessToken(newUser);

    setRefreshCookie(res, refreshToken);

    return res.status(201).json(
        new ApiResponse(
            201,
            {
                accessToken,
                user: getSafeUser(newUser),
            },
            "User registered successfully"
        )
    );
});


// LOGIN USER
// POST /api/v1/auth/login

export const loginUser = asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select("+password");

    if (
        !user ||
        !(await user.isPasswordCorrect(password))
    ) {
        throw new ApiError(
            401,
            "Invalid email or password"
        );
    }

    const refreshToken = await createSession(user._id);

    const accessToken = generateAccessToken(user);

    setRefreshCookie(res, refreshToken);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                accessToken,
                user: getSafeUser(user),
            },
            "User logged in successfully"
        )
    );
});


// REFRESH ACCESS TOKEN
// POST /api/v1/auth/refresh-access-token

export const refreshAccessToken = asyncHandler(
    async (req, res) => {
        const incomingRefreshToken =
            req.cookies?.[refreshCookieName];

        if (!incomingRefreshToken) {
            throw new ApiError(
                401,
                "Refresh token is missing"
            );
        }

        const incomingTokenHash =
            hashRefreshToken(incomingRefreshToken);

        const session = await Session.findOne({
            refreshTokenHash: incomingTokenHash,
            expiresAt: { $gt: new Date() },
        });

        if (!session) {
            throw new ApiError(
                401,
                "Invalid or expired refresh token"
            );
        }

        const user = await User.findById(session.userId);

        if (!user) {
            await Session.deleteOne({ _id: session._id });

            throw new ApiError(
                401,
                "User no longer exists"
            );
        }

        // Generate a new refresh token.
        const newRefreshToken = generateRefreshToken();

        const newTokenHash = hashRefreshToken(newRefreshToken);

        const newExpiresAt = new Date(
            Date.now() + REFRESH_TOKEN_MAX_AGE
        );

        // Atomically rotate the refresh token.
        // Only one request can successfully rotate this session.
        const updatedSession = await Session.findOneAndUpdate(
            {
                _id: session._id,
                refreshTokenHash: incomingTokenHash,
                expiresAt: { $gt: new Date() },
            },
            {
                $set: {
                    refreshTokenHash: newTokenHash,
                    expiresAt: newExpiresAt,
                },
            },
            {
                new: true,
            }
        );

        if (!updatedSession) {
            throw new ApiError(
                401,
                "Refresh token has already been used"
            );
        }

        const accessToken = generateAccessToken(user);

        setRefreshCookie(res, newRefreshToken);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    accessToken,
                    user: getSafeUser(user),
                },
                "Access token refreshed successfully"
            )
        );
    }
);


// LOGOUT USER
// POST /api/v1/auth/logout

export const logoutUser = asyncHandler(async (req, res) => {
    const incomingRefreshToken =
        req.cookies?.[refreshCookieName];

    if (incomingRefreshToken) {
        await Session.deleteOne({
            refreshTokenHash: hashRefreshToken(
                incomingRefreshToken
            ),
        });
    }

    clearRefreshCookie(res);

    return res.status(200).json(
        new ApiResponse(
            200,
            null,
            "User logged out successfully"
        )
    );
});