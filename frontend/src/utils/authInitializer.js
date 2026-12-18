import api from "../api/axios";
import {
    setCredentials,
    clearAuth,
    finishAuthInitialization,
} from "../features/auth/authSlice";

let initializationPromise = null;

const initializeAuth = (dispatch) => {
    if (!initializationPromise) {
        initializationPromise = api
            .post("/auth/refresh-access-token")
            .then((response) => {
                const { accessToken, user } = response.data.data;

                dispatch(setCredentials({ accessToken, user }));
            })
            .catch((error) => {
                if (error.response?.status === 401) {
                    dispatch(clearAuth());
                }
            })
            .finally(() => {
                dispatch(finishAuthInitialization());
            });
    }

    return initializationPromise;
};

export default initializeAuth;