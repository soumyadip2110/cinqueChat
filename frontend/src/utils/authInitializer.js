import api from "../api/axios";
import {
    setCredentials,
    clearAuth,
    finishAuthInitialization,
} from "../features/auth/authSlice";

let initializationPromise = null;

const initializeAuth = (dispatch) => {
    // Prevent duplicate refresh calls, including React StrictMode's
    // development effect re-run.
    if (!initializationPromise) {
        initializationPromise = api
            .post("/auth/refresh-access-token")
            .then((response) => {
                const { accessToken, user } = response.data.data;

                dispatch(setCredentials({ accessToken, user }));
            })
            .catch(() => {
                // No valid session, or refresh failed.
                dispatch(clearAuth());
            })
            .finally(() => {
                dispatch(finishAuthInitialization());
            });
    }

    return initializationPromise;
};

export default initializeAuth;