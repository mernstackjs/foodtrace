import { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";

const CHAIN_ID = 31337;

const ROLES = [
    "Producer",
    "Processor",
    "QualityInspector",
    "ColdStorage",
    "Transporter",
    "Retailer",
];

async function waitForReceipt(provider, hash) {
    for (let attempt = 0; attempt < 40; attempt++) {
        const receipt = await provider.request({
            method: "eth_getTransactionReceipt",
            params: [hash],
        });

        if (receipt) return receipt;

        await new Promise((resolve) =>
            setTimeout(resolve, 1500)
        );
    }

    throw new Error(
        `Transaction submitted but confirmation is pending: ${hash}`
    );
}

export default function AdminRoleForm() {
    const { profile, accessToken } = useAuth();

    const [walletAddress, setWalletAddress] = useState("");
    const [roleName, setRoleName] = useState("Producer");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);

    async function handleSubmit(event) {
        event.preventDefault();

        setLoading(true);
        setError("");
        setResult(null);

        try {
            if (!accessToken || profile?.roleName !== "Admin") {
                throw new Error("Admin authentication required");
            }

            const provider = window.ethereum;

            if (!provider?.request) {
                throw new Error("MetaMask is not available");
            }

            const target = walletAddress.trim();

            if (!/^0x[a-fA-F0-9]{40}$/.test(target)) {
                throw new Error("Enter a valid wallet address");
            }

            const chainId = await provider.request({
                method: "eth_chainId",
            });

            if (Number(chainId) !== CHAIN_ID) {
                throw new Error("Switch to Hardhat Local");
            }

            const accounts = await provider.request({
                method: "eth_accounts",
            });

            const adminWallet = accounts?.[0];

            if (
                !adminWallet ||
                adminWallet.toLowerCase() !==
                profile.walletAddress.toLowerCase()
            ) {
                throw new Error(
                    "Connected wallet does not match Admin login"
                );
            }

            // Prepare role assignment using protected backend API
            const response = await fetch(
                "/api/admin/roles/prepare",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${accessToken}`,
                    },
                    body: JSON.stringify({
                        walletAddress: target,
                        roleName,
                    }),
                }
            );

            const prepared = await response.json();

            if (!response.ok) {
                throw new Error(
                    prepared.error || "Could not prepare role assignment"
                );
            }

            const tx = prepared.transaction;

            // Verify destination contract using backend status
            const statusResponse = await fetch(
                "/api/blockchain/status"
            );

            if (!statusResponse.ok) {
                throw new Error("Blockchain status unavailable");
            }

            const status = await statusResponse.json();

            if (
                !status.deployed ||
                Number(status.chainId) !== CHAIN_ID ||
                tx?.to?.toLowerCase() !==
                status.contractAddress?.toLowerCase() ||
                tx?.from?.toLowerCase() !==
                adminWallet.toLowerCase() ||
                Number(tx?.chainId) !== CHAIN_ID ||
                !/^0x[0-9a-fA-F]+$/.test(tx?.data ?? "") ||
                prepared.walletAddress?.toLowerCase() !==
                target.toLowerCase() ||
                prepared.roleName !== roleName
            ) {
                throw new Error("Invalid prepared transaction");
            }

            // Confirm wallet has not changed
            const latestAccounts = await provider.request({
                method: "eth_accounts",
            });

            const latestChain = await provider.request({
                method: "eth_chainId",
            });

            if (
                latestAccounts?.[0]?.toLowerCase() !==
                adminWallet.toLowerCase() ||
                Number(latestChain) !== CHAIN_ID
            ) {
                throw new Error("Admin wallet changed");
            }

            // MetaMask signs and sends assignRole transaction
            const hash = await provider.request({
                method: "eth_sendTransaction",
                params: [{
                    from: adminWallet,
                    to: tx.to,
                    data: tx.data,
                }],
            });

            const receipt = await waitForReceipt(
                provider,
                hash
            );

            if (Number(receipt.status) !== 1) {
                throw new Error("Role assignment transaction failed");
            }

            // Verify assigned role from blockchain
            const verifyResponse = await fetch(
                `/api/roles/${encodeURIComponent(target)}`
            );

            if (!verifyResponse.ok) {
                throw new Error(
                    `Transaction confirmed but role verification failed: ${hash}`
                );
            }

            const verification = await verifyResponse.json();

            if (
                verification.roleName !== roleName ||
                verification.roleId !== prepared.roleId
            ) {
                throw new Error(
                    `Transaction confirmed but unexpected role was returned: ${hash}`
                );
            }

            setResult({
                walletAddress: target,
                roleName,
                hash,
            });

        } catch (err) {
            setError(
                err.code === 4001
                    ? "Transaction rejected in MetaMask"
                    : err.message || "Role assignment failed"
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <section className="mt-10 rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-2xl font-bold">
                Assign Blockchain Role
            </h2>

            <p className="mt-2 text-sm text-slate-500">
                Register a new supply chain actor on FoodTrace.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                <label className="block">
                    <span className="text-sm font-medium">
                        New User Wallet Address
                    </span>

                    <input
                        required
                        value={walletAddress}
                        onChange={(e) => setWalletAddress(e.target.value)}
                        placeholder="0x..."
                        className="mt-1 w-full rounded-lg border p-3"
                    />
                </label>

                <label className="block">
                    <span className="text-sm font-medium">
                        Assign Role
                    </span>

                    <select
                        value={roleName}
                        onChange={(e) => setRoleName(e.target.value)}
                        className="mt-1 w-full rounded-lg border p-3"
                    >
                        {ROLES.map((role) => (
                            <option key={role} value={role}>
                                {role}
                            </option>
                        ))}
                    </select>
                </label>

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-50"
                >
                    {loading
                        ? "Assigning Role..."
                        : "Assign Role with MetaMask"}
                </button>
            </form>

            {error && (
                <p role="alert" className="mt-4 text-sm text-red-600">
                    {error}
                </p>
            )}

            {result && (
                <div className="mt-6 rounded-lg bg-emerald-50 p-4">
                    <p className="font-semibold text-emerald-800">
                        Role assigned successfully!
                    </p>

                    <p className="mt-2">
                        Role: {result.roleName}
                    </p>

                    <p className="mt-2 break-all text-sm">
                        Wallet: {result.walletAddress}
                    </p>

                    <p className="mt-2 break-all text-xs">
                        Transaction: {result.hash}
                    </p>
                </div>
            )}
        </section>
    );
}
