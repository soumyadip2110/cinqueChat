import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";

import { logoutUser } from "../api/auth.api";
import { clearAuth } from "../features/auth/authSlice";

const Chat = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const user = useSelector((state) => state.auth.user);

    const [error, setError] = useState("");
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    const handleLogout = async () => {
        setError("");
        setIsLoggingOut(true);

        try {
            await logoutUser();

            dispatch(clearAuth());
            navigate("/login", { replace: true });
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Logout failed. Please try again."
            );
        } finally {
            setIsLoggingOut(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-100">
            <header className="flex items-center justify-between border-b bg-white px-6 py-4">
                <h1 className="text-xl font-bold text-gray-900">cinqueChat</h1>

                <button
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-60"
                >
                    {isLoggingOut ? "Logging out..." : "Logout"}
                </button>
            </header>

            <main className="flex min-h-[80vh] items-center justify-center px-4">
                <div className="text-center">
                    <h2 className="text-2xl font-semibold text-gray-800">
                        Welcome, {user?.username}!
                    </h2>

                    <p className="mt-2 text-gray-500">
                        Your chat interface will be built here.
                    </p>

                    {error && (
                        <p className="mt-4 text-sm text-red-600">{error}</p>
                    )}
                </div>
            </main>
        </div>
    );
};

export default Chat;