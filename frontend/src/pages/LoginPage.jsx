import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { useNavigate } from "react-router";
const HARDHAT_CHAIN_ID = "0x7a69"; // 31337

function stringToHex(value) {
    const bytes = new TextEncoder().encode(value);

    return (
        "0x" +
        Array.from(bytes, (byte) =>
            byte.toString(16).padStart(2, "0")
        ).join("")
    );
}

export default function LoginPage() {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const { profile, signIn, signOut } = useAuth();

    const navigate = useNavigate();

    useEffect(() => {
        const provider = window.ethereum;

        if (!provider?.on) return;

        const clearSession = () => {
            signOut()
            setError("Wallet changed. Please sign in again.");
        };

        provider.on("accountsChanged", clearSession);
        provider.on("chainChanged", clearSession);

        return () => {
            provider.removeListener?.(
                "accountsChanged",
                clearSession
            );
            provider.removeListener?.(
                "chainChanged",
                clearSession
            );
        };
    }, [signOut]);

    async function handleLogin() {
        setLoading(true);
        setError("");
        signOut();

        try {
            const provider = window.ethereum;

            if (!provider?.request) {
                throw new Error(
                    "No browser wallet found. Install or enable a compatible wallet."
                );
            }

            // 1. Connect the wallet
            const accounts = await provider.request({
                method: "eth_requestAccounts",
            });

            const walletAddress = accounts?.[0];

            if (!walletAddress) {
                throw new Error("No wallet account selected.");
            }

            // 2. Verify local Hardhat network
            const chainId = await provider.request({
                method: "eth_chainId",
            });

            if (
                chainId.toLowerCase() !== HARDHAT_CHAIN_ID
            ) {
                throw new Error(
                    "Switch your wallet to Hardhat Local (Chain ID 31337)."
                );
            }

            // 3. Request an authentication challenge
            const challengeResponse = await fetch(
                "/api/auth/challenge",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ walletAddress }),
                }
            );

            const challenge =
                await challengeResponse.json();

            if (!challengeResponse.ok) {
                throw new Error(
                    challenge.error || "Challenge request failed"
                );
            }

            // 4. Sign message using the browser wallet
            const signature = await provider.request({
                method: "personal_sign",
                params: [
                    stringToHex(challenge.message),
                    walletAddress,
                ],
            });

            // 5. Verify signature and receive JWT
            const verifyResponse = await fetch(
                "/api/auth/verify",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        walletAddress,
                        signature,
                    }),
                }
            );

            const login = await verifyResponse.json();

            if (!verifyResponse.ok || !login.accessToken) {
                throw new Error(
                    login.error || "Authentication failed"
                );
            }

            // 6. Fetch the authenticated blockchain role
            const profileResponse = await fetch(
                "/api/auth/me",
                {
                    headers: {
                        Authorization: `Bearer ${login.accessToken}`,
                    },
                }
            );

            const user = await profileResponse.json();

            if (!profileResponse.ok || !user.authenticated) {
                throw new Error(
                    user.error || "Could not load user profile"
                );
            }

            // Ensure the wallet did not change during login
            const currentAccounts = await provider.request({
                method: "eth_accounts",
            });

            const currentChain = await provider.request({
                method: "eth_chainId",
            });

            if (
                currentAccounts?.[0]?.toLowerCase() !==
                walletAddress.toLowerCase() ||
                currentChain.toLowerCase() !== HARDHAT_CHAIN_ID
            ) {
                throw new Error(
                    "Wallet changed during authentication. Please try again."
                );
            }

            signIn(login.accessToken, user);
            navigate("/dashboard", { replace: true });
        } catch (err) {
            setError(
                err.code === 4001
                    ? "Wallet request was rejected."
                    : err.message || "Login failed"
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="flex min-h-[80vh] items-center
                     justify-center px-4 py-10">
            <section className="w-full max-w-md rounded-2xl
                          border border-slate-200
                          bg-white p-8 shadow-sm">
                <div className="mb-8 text-center">
                    <h1 className="text-3xl font-bold text-emerald-700">
                        FoodTrace
                    </h1>

                    <p className="mt-2 text-slate-500">
                        Secure wallet authentication
                    </p>
                </div>

                {!profile ? (
                    <button
                        onClick={handleLogin}
                        disabled={loading}
                        className="w-full rounded-xl bg-emerald-700
                       px-5 py-3 font-semibold text-white
                       hover:bg-emerald-800
                       disabled:opacity-50"
                    >
                        {loading
                            ? "Connecting..."
                            : "Connect Wallet & Sign In"}
                    </button>
                ) : (
                    <div className="space-y-4">
                        <div className="rounded-xl bg-emerald-50
                            p-4 text-emerald-800">
                            <p className="font-semibold">
                                Authentication successful
                            </p>
                        </div>

                        <div>
                            <p className="text-sm text-slate-500">
                                Wallet Address
                            </p>
                            <p className="break-all text-sm font-medium">
                                {profile.walletAddress}
                            </p>
                        </div>

                        <div>
                            <p className="text-sm text-slate-500">
                                Blockchain Role
                            </p>
                            <p className="font-semibold text-emerald-700">
                                {profile.roleName}
                            </p>
                        </div>

                        <button
                            onClick={signOut}
                            className="w-full rounded-xl border
                         border-slate-300 px-5 py-3
                         font-medium hover:bg-slate-50"
                        >
                            Sign Out
                        </button>
                    </div>
                )}

                {error && (
                    <p
                        role="alert"
                        className="mt-5 rounded-lg bg-red-50
                       p-3 text-sm text-red-700"
                    >
                        {error}
                    </p>
                )}

                <p className="mt-6 text-center text-xs text-slate-400">
                    Authentication uses your wallet signature.
                    No transaction is sent.
                </p>
            </section>
        </main>
    );
}
