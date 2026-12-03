import { Navigate, useLocation } from "react-router";
import { useAuth } from "../context/AuthContext.jsx";

export default function ProtectedRoute({
    allowedRoles,
    children,
}) {
    const { isAuthenticated, profile } = useAuth();
    const location = useLocation();

    if (!isAuthenticated || !profile) {
        return (
            <Navigate
                to="/login"
                replace
                state={{ from: location.pathname }}
            />
        );
    }

    if (!allowedRoles.includes(profile.roleName)) {
        return <Navigate to="/access-denied" replace />;
    }

    return children;
}
