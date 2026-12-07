import { Navigate, Outlet } from "react-router-dom";
import { useSelector } from "react-redux";

const ProtectedRoute = ({ children }) => {
    const { isAuthenticated, isInitializing } = useSelector(
        (state) => state.auth
    );

    if (isInitializing) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <p>Restoring session...</p>
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    return children || <Outlet />;
};

export default ProtectedRoute;