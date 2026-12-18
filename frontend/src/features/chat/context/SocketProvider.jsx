import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { io } from "socket.io-client";

import api from "../../../api/axios";
import { setCredentials, clearAuth } from "../../auth/authSlice";

const SocketContext = createContext({
    socket: null,
    onlineUserIds: new Set(),
});

export const useSocket = () => useContext(SocketContext);

const SocketProvider = ({ children }) => {
    const dispatch = useDispatch();

    const { accessToken, isAuthenticated } = useSelector(
        (state) => state.auth
    );

    const [socket, setSocket] = useState(null);
    const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());

    const refreshPromiseRef = useRef(null);

    useEffect(() => {
        if (!isAuthenticated || !accessToken) {
            setSocket(null);
            setOnlineUserIds(new Set());
            return;
        }

        const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

        // Use VITE_SOCKET_URL when the socket server has a
        // different public URL from the REST API.
        const socketUrl =
            import.meta.env.VITE_SOCKET_URL ||
            (apiBaseUrl
                ? new URL(apiBaseUrl, window.location.origin).origin
                : window.location.origin);

        const socketInstance = io(socketUrl, {
            autoConnect: false,
            withCredentials: true,
            auth: {
                token: accessToken,
            },
        });

        // Refresh the access token and let Redux recreate the socket.
        const refreshSocketSession = async () => {
            socketInstance.disconnect();

            if (!refreshPromiseRef.current) {
                refreshPromiseRef.current = api
                    .post("/auth/refresh-access-token")
                    .then((response) => {
                        const { accessToken: newAccessToken, user } =
                            response.data.data;

                        dispatch(
                            setCredentials({
                                accessToken: newAccessToken,
                                user,
                            })
                        );
                    })
                    .catch((refreshError) => {
                        if (refreshError.response?.status === 401) {
                            dispatch(clearAuth());
                        }

                        throw refreshError;
                    })
                    .finally(() => {
                        refreshPromiseRef.current = null;
                    });
            }

            try {
                await refreshPromiseRef.current;
            } catch {
                // Authentication is cleared only for HTTP 401.
                // Transient failures do not automatically log the user out.
            }
        };

        // Receive the initial online contacts list.
        socketInstance.on(
            "presence:snapshot",
            ({ onlineUserIds: userIds = [] } = {}) => {
                setOnlineUserIds(
                    new Set(userIds.map(String))
                );
            }
        );

        // Apply subsequent presence changes.
        socketInstance.on(
            "presence:update",
            ({ userId, status } = {}) => {
                if (!userId) return;

                setOnlineUserIds((currentIds) => {
                    const updatedIds = new Set(currentIds);

                    if (status === "online") {
                        updatedIds.add(String(userId));
                    } else if (status === "offline") {
                        updatedIds.delete(String(userId));
                    }

                    return updatedIds;
                });
            }
        );

        // Handle access-token expiry reported by the server.
        socketInstance.on("auth:token-expired", () => {
            refreshSocketSession();
        });

        // Handle rejected access tokens during connection.
        socketInstance.on("connect_error", (error) => {
            if (
                error.message === "Unauthorized socket connection."
            ) {
                refreshSocketSession();
            }
        });

        setSocket(socketInstance);
        socketInstance.connect();

        return () => {
            socketInstance.removeAllListeners();
            socketInstance.disconnect();

            setSocket((currentSocket) =>
                currentSocket === socketInstance
                    ? null
                    : currentSocket
            );

            setOnlineUserIds(new Set());
        };
    }, [accessToken, isAuthenticated, dispatch]);

    return (
        <SocketContext.Provider
            value={{
                socket,
                onlineUserIds,
            }}
        >
            {children}
        </SocketContext.Provider>
    );
};

export default SocketProvider;
