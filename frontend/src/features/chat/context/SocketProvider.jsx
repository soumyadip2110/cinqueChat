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

        let isActive = true;
        let refreshRetryTimer = null;
        let refreshAttempts = 0;

        const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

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

        const scheduleRefreshRetry = () => {
            if (!isActive || refreshRetryTimer) return;

            const delay = Math.min(
                5000 * 2 ** refreshAttempts,
                30000
            );

            refreshAttempts += 1;

            refreshRetryTimer = setTimeout(() => {
                refreshRetryTimer = null;
                refreshSocketSession();
            }, delay);
        };

        const refreshSocketSession = async () => {
            socketInstance.disconnect();

            if (!refreshPromiseRef.current) {
                refreshPromiseRef.current = api
                    .post("/auth/refresh-access-token")
                    .then((response) => {
                        if (!isActive) return;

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
                        if (
                            refreshError.response?.status === 401
                        ) {
                            if (isActive) {
                                dispatch(clearAuth());
                            }
                        }

                        throw refreshError;
                    })
                    .finally(() => {
                        refreshPromiseRef.current = null;
                    });
            }

            try {
                await refreshPromiseRef.current;
                refreshAttempts = 0;
            } catch (refreshError) {
                // A 401 means the refresh session is invalid.
                // Other failures may be temporary, so retry later.
                if (
                    isActive &&
                    refreshError.response?.status !== 401
                ) {
                    scheduleRefreshRetry();
                }
            }
        };

        socketInstance.on(
            "presence:snapshot",
            ({ onlineUserIds: userIds = [] } = {}) => {
                setOnlineUserIds(
                    new Set(userIds.map(String))
                );
            }
        );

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

        socketInstance.on("auth:token-expired", () => {
            refreshSocketSession();
        });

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
            isActive = false;

            if (refreshRetryTimer) {
                clearTimeout(refreshRetryTimer);
            }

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
