import api from "./axios";
import {
    setCredentials,
    clearAuth,
} from "../features/auth/authSlice";

let refreshPromise = null;

const excludedEndpoints = [
    "/auth/login",
    "/auth/register",
    "/auth/logout",
    "/auth/refresh-access-token",
];

const shouldSkipRefresh = (url = "") =>
    excludedEndpoints.some((endpoint) => url.includes(endpoint));

const setupAxiosInterceptors = (store) => {
    api.interceptors.request.use(
        (config) => {
            const accessToken = store.getState().auth.accessToken;

            if (accessToken) {
                config.headers.Authorization = `Bearer ${accessToken}`;
            }

            return config;
        },
        (error) => Promise.reject(error)
    );

    api.interceptors.response.use(
        (response) => response,

        async (error) => {
            const originalRequest = error.config;

            if (
                error.response?.status !== 401 ||
                !originalRequest ||
                originalRequest._retry ||
                shouldSkipRefresh(originalRequest.url)
            ) {
                return Promise.reject(error);
            }

            originalRequest._retry = true;

            try {
                if (!refreshPromise) {
                    refreshPromise = api
                        .post("/auth/refresh-access-token")
                        .then((response) => {
                            const { accessToken, user } = response.data.data;

                            store.dispatch(setCredentials({ accessToken, user }));

                            return accessToken;
                        })
                        .catch((refreshError) => {
                            if (refreshError.response?.status === 401) {
                                store.dispatch(clearAuth());
                            }
                            throw refreshError;
                        })
                        .finally(() => {
                            refreshPromise = null;
                        });
                }

                const newAccessToken = await refreshPromise;

                originalRequest.headers = originalRequest.headers || {};
                originalRequest.headers.Authorization =
                    `Bearer ${newAccessToken}`;

                return api(originalRequest);
            } catch (refreshError) {
                return Promise.reject(refreshError);
            }
        }
    );
};

export default setupAxiosInterceptors;