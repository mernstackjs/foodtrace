
import { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";

const CHAIN_ID = 31337;

async function waitForReceipt(provider, hash) {
    for (let attempt = 0; attempt < 40; attempt++) {
        const receipt = await provider.request({
            method: "eth_getTransactionReceipt",
            params: [hash],
        });

        if (receipt) return receipt;

        await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    throw new Error(
        `Transaction submitted, but confirmation is pending: ${hash}`
    );
}

export default function ProcessingCheckpointForm() {
    const { profile, accessToken } = useAuth();

    const [batchId, setBatchId] = useState("");
    const [details, setDetails] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);

    async function handleSubmit(event) {
        event.preventDefault();

        setLoading(true);
        setError("");
        setResult(null);

        try {
            const provider = window.ethereum;

            if (!provider?.request) {
                throw new Error("MetaMask is not available");
            }

            if (!accessToken || profile?.roleName !== "Processor") {
                throw new Error("Processor authentication required");
            }

            const chainId = await provider.request({
                method: "eth_chainId",
            });

            if (Number(chainId) !== CHAIN_ID) {
                throw new Error("Switch to Hardhat Local network");
            }

            const accounts = await provider.request({
                method: "eth_accounts",
            });

            const wallet = accounts?.[0];

            if (
                !wallet ||
                wallet.toLowerCase() !==
                profile.walletAddress.toLowerCase()
            ) {
                throw new Error("Connected wallet does not match your login");
            }

            const id = batchId.trim();

            // Prepare transaction using the protected Processor API
            const response = await fetch(
                "/api/processor/checkpoints/prepare",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${accessToken}`,
                    },
                    body: JSON.stringify({
                        batchId: id,
                        details: details.trim(),
                    }),
                }
            );

            const prepared = await response.json();

            if (!response.ok) {
                throw new Error(
                    prepared.error || "Could not prepare checkpoint"
                );
            }

            const tx = prepared.transaction;

            if (
                !tx?.to ||
                !tx?.data ||
                tx.from?.toLowerCase() !== wallet.toLowerCase() ||
                Number(tx.chainId) !== CHAIN_ID
            ) {
                throw new Error("Invalid prepared transaction");
            }

            // Check MetaMask account and network again
            const latestAccounts = await provider.request({
                method: "eth_accounts",
            });

            const latestChain = await provider.request({
                method: "eth_chainId",
            });

            if (
                latestAccounts?.[0]?.toLowerCase() !==
                wallet.toLowerCase() ||
                Number(latestChain) !== CHAIN_ID
            ) {
                throw new Error("Wallet changed during preparation");
            }

            // MetaMask signs and submits the transaction
            const hash = await provider.request({
                method: "eth_sendTransaction",
                params: [
                    {
                        from: wallet,
                        to: tx.to,
                        data: tx.data,
                    },
                ],
            });

            const receipt = await waitForReceipt(provider, hash);

            if (receipt.status !== "0x1") {
                throw new Error("Processing transaction failed");
            }

            // Verify checkpoint on blockchain using backend
            const batchResponse = await fetch(
                `/api/batches/${encodeURIComponent(id)}`
            );

            if (!batchResponse.ok) {
                throw new Error(
                    `Transaction confirmed, but verification failed: ${hash}`
                );
            }

            const batchData = await batchResponse.json();

            const processingExists = batchData.history?.some(
                (checkpoint) =>
                    checkpoint.stage === "Processing" &&
                    checkpoint.actor?.toLowerCase() ===
                    wallet.toLowerCase()
            );

            if (!processingExists) {
                throw new Error(
                    `Transaction confirmed, but checkpoint not found: ${hash}`
                );
            }

            setResult({ batchId: id, hash });
        } catch (err) {
            setError(
                err.code === 4001
                    ? "Transaction rejected in MetaMask"
                    : err.message || "Processing checkpoint failed"
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <section className="mt-10 rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-2xl font-bold">
                Processing Checkpoint
            </h2>

            <p className="mt-2 text-sm text-slate-500">
                Record food processing information on the blockchain.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <label className="block">
                    <span className="text-sm font-medium">
                        Batch ID
                    </span>
                    <input
                        required
                        value={batchId}
                        onChange={(e) => setBatchId(e.target.value)}
                        placeholder="CHK-2026-002"
                        className="mt-1 w-full rounded-lg border p-3"
                    />
                </label>

                <label className="block">
                    <span className="text-sm font-medium">
                        Processing Details
                    </span>
                    <textarea
                        required
                        value={details}
                        onChange={(e) => setDetails(e.target.value)}
                        placeholder="Chicken cleaned, cut and packaged"
                        rows={4}
                        className="mt-1 w-full rounded-lg border p-3"
                    />
                </label>

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-50"
                >
                    {loading
                        ? "Processing..."
                        : "Add Processing Checkpoint"}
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
                        Processing checkpoint confirmed!
                    </p>
                    <p className="mt-2">
                        Batch: {result.batchId}
                    </p>
                    <p className="mt-2 break-all text-xs">
                        Transaction: {result.hash}
                    </p>
                </div>
            )}
        </section>
    );
}
