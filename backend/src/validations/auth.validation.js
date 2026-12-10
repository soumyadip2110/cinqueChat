import { z } from "zod";

// Shared password validation for registration and login.
const passwordSchema = z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .refine(
        (value) => Buffer.byteLength(value, "utf8") <= 72,
        "Password is too long"
    );

export const registerSchema = z.object({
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

export const loginSchema = z.object({
    email: z
        .string()
        .trim()
        .email("Enter a valid email address")
        .transform((value) => value.toLowerCase()),

    password: passwordSchema,
});
