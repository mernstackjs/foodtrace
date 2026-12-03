
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [session, setSession] = useState(null);

    const signIn = useCallback((accessToken, profile) => {
        setSession({
            accessToken,
            profile,
        });
    }, []);

    const signOut = useCallback(() => {
        setSession(null);
    }, []);

    // Clear the session if MetaMask account or chain changes.
    useEffect(() => {
        const provider = window.ethereum;

        if (!provider?.on) return;

        provider.on("accountsChanged", signOut);
        provider.on("chainChanged", signOut);

        return () => {
            provider.removeListener?.("accountsChanged", signOut);
            provider.removeListener?.("chainChanged", signOut);
        };
    }, [signOut]);

    const value = useMemo(
        () => ({
            profile: session?.profile ?? null,
            accessToken: session?.accessToken ?? null,
            isAuthenticated: Boolean(session?.accessToken),
            signIn,
            signOut,
        }),
        [session, signIn, signOut]
    );

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error(
            "useAuth must be used inside AuthProvider"
        );
    }

    return context;
}
