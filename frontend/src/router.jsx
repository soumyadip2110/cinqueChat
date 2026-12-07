import { createBrowserRouter, Navigate } from "react-router-dom";
import { useSelector } from "react-redux";

import App from "./App";
import ProtectedRoute from "./components/common/ProtectedRoute";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Chat from "./pages/Chat";

// Redirect authenticated users away from public pages.
function PublicRoute({ children }) {
    const { isAuthenticated } = useSelector(
        (state) => state.auth
    );

    return isAuthenticated ? (
        <Navigate to="/chat" replace />
    ) : (
        children
    );
}

// Redirect the root and unknown routes.
function RootRedirect() {
    const { isAuthenticated } = useSelector(
        (state) => state.auth
    );

    return (
        <Navigate
            to={isAuthenticated ? "/chat" : "/login"}
            replace
        />
    );
}

const router = createBrowserRouter([
    {
        path: "/",
        element: <App />,
        children: [
            {
                element: <ProtectedRoute />,
                children: [
                    {
                        path: "chat",
                        element: <Chat />,
                    },
                ],
            },
            {
                path: "login",
                element: (
                    <PublicRoute>
                        <Login />
                    </PublicRoute>
                ),
            },
            {
                path: "register",
                element: (
                    <PublicRoute>
                        <Register />
                    </PublicRoute>
                ),
            },
            {
                index: true,
                element: <RootRedirect />,
            },
            {
                path: "*",
                element: <RootRedirect />,
            },
        ],
    },
]);

export default router;