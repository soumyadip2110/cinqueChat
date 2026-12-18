import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";

import ApiResponse from "./utils/ApiResponse.js";

import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import conversationRoutes from "./routes/conversation.routes.js";
import messageRoutes from "./routes/message.routes.js";

import { notFound, errorHandler } from "./middlewares/error.middleware.js";

const app = express();

app.set("trust proxy", 1);

// Security middleware
app.use(helmet());


// CORS configuration
app.use(
    cors({
        origin:
            process.env.CLIENT_URL || "http://localhost:5173",

        credentials: true,
    })
);


// Request parsing
app.use(express.json({ limit: "1mb" }));

app.use(
    express.urlencoded({
        extended: true,
        limit: "1mb",
    })
);


// Cookie parsing
app.use(cookieParser());


// Health check
app.get("/api/v1/health", (req, res) => {
    return res.status(200).json(
        new ApiResponse(
            200,
            { status: "OK" },
            "Server is running"
        )
    );
});


// API routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/conversations", conversationRoutes);
app.use("/api/v1/messages", messageRoutes);

// 404 handler
app.use(notFound);


// Centralized error handler
app.use(errorHandler);

export default app;