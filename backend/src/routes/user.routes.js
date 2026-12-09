import { Router } from "express";
import { z } from "zod";

import { searchUsers } from "../controllers/user.controller.js";
import verifyJWT from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";

const router = Router();


// USER SEARCH VALIDATION
const searchUsersSchema = z.object({
    q: z
        .string()
        .trim()
        .min(2, "Search query must contain at least 2 characters")
        .max(254, "Search query is too long"),
});


// SEARCH USERS
router.get(
    "/search",
    verifyJWT,
    validate(searchUsersSchema, "query"),
    searchUsers
);

export default router;
