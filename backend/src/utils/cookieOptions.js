export const refreshCookieName =
    process.env.COOKIE_NAME || "cinqueChatRefreshToken";

export const cookieOptions = {
    httpOnly: true,

    secure:
        process.env.COOKIE_SECURE === "true" ||
        process.env.NODE_ENV === "production",

    sameSite: process.env.COOKIE_SAME_SITE || "lax",

    path: "/api/v1/auth",

    ...(process.env.COOKIE_DOMAIN && {
        domain: process.env.COOKIE_DOMAIN,
    }),
};