import { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";

const CHAIN_ID = 31337;


export const CUSTODY_ROLES = [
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
        `Transaction submitted. Check confirmation: ${hash}`
    );
}

export default function TransferCustodyForm() {
    const { profile, accessToken } = useAuth();

    const [batchId, setBatchId] = useState("");
    const [newCustodian, setNewCustodian] = useState("");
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

            if (!accessToken || !CUSTODY_ROLES.includes(profile?.roleName)) {
                throw new Error("Supply chain actor authentication required");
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
                throw new Error("Wallet does not match your login");
            }

            const id = batchId.trim();
            const recipient = newCustodian.trim();

            // Ask backend to prepare the transfer
            const response = await fetch(
                "/api/custody/transfers/prepare",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${accessToken}`,
                    },
                    body: JSON.stringify({
                        batchId: id,
                        newCustodian: recipient,
                    }),
                }
            );

            const prepared = await response.json();

            if (!response.ok) {
                throw new Error(
                    prepared.error || "Could not prepare transfer"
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

            // Confirm wallet has not changed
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
                throw new Error("Wallet changed during transfer");
            }

            // MetaMask signs and sends transaction
            const hash = await provider.request({
                method: "eth_sendTransaction",
                params: [{
                    from: wallet,
                    to: tx.to,
                    data: tx.data,
                }],
            });

            const receipt = await waitForReceipt(provider, hash);

            if (receipt.status !== "0x1") {
                throw new Error("Transfer transaction failed");
            }

            // Verify new custodian on blockchain through backend
            const batchResponse = await fetch(
                `/api/batches/${encodeURIComponent(id)}`
            );

            if (!batchResponse.ok) {
                throw new Error(
                    `Transaction confirmed, but batch verification failed: ${hash}`
                );
            }

            const batchData = await batchResponse.json();

            if (
                batchData.batch?.currentCustodian?.toLowerCase() !==
                recipient.toLowerCase()
            ) {
                throw new Error(
                    `Transaction confirmed, but custodian verification failed: ${hash}`
                );
            }

            setResult({ batchId: id, hash });
        } catch (err) {
            setError(
                err.code === 4001
                    ? "Transfer rejected in MetaMask"
                    : err.message || "Transfer failed"
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <section className="mt-10 rounded-xl border
                        border-slate-200 bg-white p-6">
            <h2 className="text-2xl font-bold">
                Transfer Custody
            </h2>

            <p className="mt-2 text-sm text-slate-500">
                Transfer a batch to the next supply chain actor.
            </p>

            <form onSubmit={handleSubmit}
                className="mt-6 space-y-4">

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
                        New Custodian Wallet
                    </span>
                    <input
                        required
                        value={newCustodian}
                        onChange={(e) =>
                            setNewCustodian(e.target.value)
                        }
                        placeholder="0x..."
                        className="mt-1 w-full rounded-lg border p-3"
                    />
                </label>

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-emerald-700
                     px-5 py-3 font-semibold text-white
                     disabled:opacity-50"
                >
                    {loading
                        ? "Processing Transfer..."
                        : "Transfer Custody"}
                </button>
            </form>

            {error && (
                <p role="alert" className="mt-4 text-red-600">
                    {error}
                </p>
            )}

            {result && (
                <div className="mt-6 rounded-lg bg-emerald-50 p-4">
                    <p className="font-semibold text-emerald-800">
                        Custody transferred successfully!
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
