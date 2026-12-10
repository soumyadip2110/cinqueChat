import { z } from "zod";

export const searchUsersSchema = z.object({
    q: z
        .string()
        .trim()
        .min(2, "Search query must contain at least 2 characters")
        .max(254, "Search query is too long"),
});
