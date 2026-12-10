import { z } from "zod";

export const createDirectConversationSchema = z.object({
    participantId: z
        .string()
        .regex(/^[0-9a-fA-F]{24}$/, "Invalid participant ID."),
});
