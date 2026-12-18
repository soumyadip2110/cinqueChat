import { Server } from "socket.io";
import jwt from "jsonwebtoken";

import User from "../models/user.model.js";
import Conversation from "../models/conversation.model.js";

const onlineUsers = new Map();

let io;

const getUserRoom = (userId) => `user:${userId}`;

const getContactIds = async (userId) => {
    const participantIds = await Conversation.distinct(
        "participants",
        { participants: userId }
    );

    return participantIds
        .map((id) => id.toString())
        .filter((id) => id !== userId.toString());
};

const emitPresenceToContacts = async (userId, status) => {
    const contactIds = await getContactIds(userId);

    contactIds.forEach((contactId) => {
        io.to(getUserRoom(contactId)).emit("presence:update", {
            userId,
            status,
        });
    });
};

const getOnlineContactIds = async (userId) => {
    const contactIds = await getContactIds(userId);

    return contactIds.filter((contactId) =>
        onlineUsers.has(contactId)
    );
};

export const initializeSocket = (httpServer) => {
    io = new Server(httpServer, {
        cors: {
            origin: process.env.CLIENT_URL || "http://localhost:5173",
            credentials: true,
        },
    });

    // Authenticate every socket connection using the existing access token.
    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error("Unauthorized socket connection."));
            }

            const decodedToken = jwt.verify(
                token,
                process.env.ACCESS_TOKEN_SECRET
            );

            if (!decodedToken?._id || !decodedToken?.exp) {
                return next(new Error("Unauthorized socket connection."));
            }

            const user = await User.findById(decodedToken._id)
                .select("_id");

            if (!user) {
                return next(new Error("Unauthorized socket connection."));
            }

            socket.data.userId = user._id.toString();
            socket.data.tokenExpiresAt = decodedToken.exp * 1000;

            next();
        } catch {
            next(new Error("Unauthorized socket connection."));
        }
    });

    io.on("connection", (socket) => {
        const userId = socket.data.userId;

        let userSockets = onlineUsers.get(userId);

        const isFirstConnection = !userSockets;

        if (!userSockets) {
            userSockets = new Set();
            onlineUsers.set(userId, userSockets);
        }

        userSockets.add(socket.id);

        // Every user's sockets join the same private room.
        socket.join(getUserRoom(userId));

        // Disconnect this socket when its access token expires.
        let disconnectTimer;

        const tokenExpiryTimer = setTimeout(() => {
            socket.emit("auth:token-expired");

            // Allow the client time to receive the expiry event.
            disconnectTimer = setTimeout(() => {
                if (socket.connected) {
                    socket.disconnect(true);
                }
            }, 1000);
        }, Math.max(0, socket.data.tokenExpiresAt - Date.now()));

        // Send the connecting user a snapshot of online contacts.
        getOnlineContactIds(userId)
            .then((onlineContactIds) => {
                if (socket.connected) {
                    socket.emit("presence:snapshot", {
                        onlineUserIds: onlineContactIds,
                    });
                }
            })
            .catch((error) => {
                console.error(
                    "Unable to load online contacts:",
                    error.message
                );
            });

        // Notify contacts only when this is the user's first connection.
        if (isFirstConnection) {
            emitPresenceToContacts(userId, "online").catch((error) => {
                console.error(
                    "Unable to broadcast online presence:",
                    error.message
                );
            });
        }

        socket.on("disconnect", () => {
            clearTimeout(tokenExpiryTimer);
            clearTimeout(disconnectTimer);

            const currentSockets = onlineUsers.get(userId);

            if (!currentSockets) return;

            currentSockets.delete(socket.id);

            // Keep the user online while another tab/device is connected.
            if (currentSockets.size > 0) return;

            onlineUsers.delete(userId);

            emitPresenceToContacts(userId, "offline").catch((error) => {
                console.error(
                    "Unable to broadcast offline presence:",
                    error.message
                );
            });
        });
    });

    return io;
};

// Used by controllers and other backend services to emit events.
export const getIO = () => {
    if (!io) {
        throw new Error("Socket.IO has not been initialized.");
    }

    return io;
};
