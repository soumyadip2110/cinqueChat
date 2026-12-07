import { createSlice } from "@reduxjs/toolkit";

const initialState = {
    user: null,
    accessToken: null,
    isAuthenticated: false,
    isInitializing: true,
};

const authSlice = createSlice({
    name: "auth",
    initialState,
    reducers: {
        setCredentials: (state, action) => {
            const { user, accessToken } = action.payload;

            state.user = user;
            state.accessToken = accessToken;
            state.isAuthenticated = Boolean(user && accessToken);
        },

        clearAuth: (state) => {
            state.user = null;
            state.accessToken = null;
            state.isAuthenticated = false;
        },

        finishAuthInitialization: (state) => {
            state.isInitializing = false;
        },
    },
});

export const {
    setCredentials,
    clearAuth,
    finishAuthInitialization,
} = authSlice.actions;

export default authSlice.reducer;