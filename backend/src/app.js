import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";

import ApiResponse from "./utils/ApiResponse.js";
import { notFound, errorHandler } from "./middlewares/error.middleware.js";

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
    cors({
        origin: process.env.CLIENT_URL || "http://localhost:5173",
        credentials: true,
    })
);

// Request parsing
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Cookie parsing
app.use(cookieParser());

// Health check
app.get("/api/v1/health", (req, res) => {
    res.status(200).json(
        new ApiResponse(200, { status: "OK" }, "Server is running")
    );
});

// 404 and centralized error handling
app.use(notFound);
app.use(errorHandler);

export default app;