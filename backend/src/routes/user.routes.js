import { Router } from "express";

import { searchUsers } from "../controllers/user.controller.js";

import verifyJWT from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";

import { searchUsersSchema } from "../validations/user.validation.js";

const router = Router();

router.get(
    "/search",
    verifyJWT,
    validate(searchUsersSchema, "query"),
    searchUsers
);

export default router;
