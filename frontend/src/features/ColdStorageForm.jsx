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

        await new Promise((resolve) =>
            setTimeout(resolve, 1500)
        );
    }

    throw new Error(
        `Transaction submitted, confirmation pending: ${hash}`
    );
}

export default function ColdStorageForm() {
    const { profile, accessToken } = useAuth();

    const [batchId, setBatchId] = useState("");
    const [location, setLocation] = useState("");
    const [temperature, setTemperature] = useState("");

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

            if (
                !accessToken ||
                profile?.roleName !== "ColdStorage"
            ) {
                throw new Error(
                    "Cold Storage authentication required"
                );
            }

            const id = batchId.trim();
            const storageLocation = location.trim();
            const temp = Number(temperature);

            if (
                !id ||
                !storageLocation ||
                temperature.trim() === "" ||
                !Number.isInteger(temp) ||
                temp < -32768 ||
                temp > 32767
            ) {
                throw new Error(
                    "Enter a valid batch, location and whole-number temperature"
                );
            }

            // 1. Verify Hardhat network
            const chainId = await provider.request({
                method: "eth_chainId",
            });

            if (Number(chainId) !== CHAIN_ID) {
                throw new Error(
                    "Switch MetaMask to Hardhat Local"
                );
            }

            // 2. Verify connected wallet
            const accounts = await provider.request({
                method: "eth_accounts",
            });

            const wallet = accounts?.[0];

            if (
                !wallet ||
                wallet.toLowerCase() !==
                profile.walletAddress.toLowerCase()
            ) {
                throw new Error(
                    "Connected wallet does not match your login"
                );
            }

            // 3. Prepare transaction through backend
            const response = await fetch(
                "/api/storage/temperatures/prepare",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${accessToken}`,
                    },
                    body: JSON.stringify({
                        batchId: id,
                        location: storageLocation,
                        temperatureCelsius: temp,
                    }),
                }
            );

            const prepared = await response.json();

            if (!response.ok) {
                throw new Error(
                    prepared.error ||
                    "Could not prepare cold storage transaction"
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

            // 4. Recheck wallet before signing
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
                throw new Error(
                    "Wallet changed during preparation"
                );
            }

            // 5. MetaMask signs and sends transaction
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
                throw new Error(
                    "Cold storage transaction failed"
                );
            }

            // 6. Verify checkpoint through backend
            const batchResponse = await fetch(
                `/api/batches/${encodeURIComponent(id)}`
            );

            if (!batchResponse.ok) {
                throw new Error(
                    `Transaction confirmed, but verification failed: ${hash}`
                );
            }

            const data = await batchResponse.json();
            const lastEvent = data.history?.at(-1);

            if (
                lastEvent?.stage !== "Cold Storage" ||
                lastEvent?.actor?.toLowerCase() !==
                wallet.toLowerCase() ||
                lastEvent?.details !== storageLocation ||
                Number(lastEvent?.temperatureCelsius) !== temp
            ) {
                throw new Error(
                    `Transaction confirmed, but temperature verification failed: ${hash}`
                );
            }

            setResult({
                batchId: id,
                location: storageLocation,
                temperature: temp,
                hash,
            });
        } catch (err) {
            setError(
                err.code === 4001
                    ? "Transaction rejected in MetaMask"
                    : err.message || "Cold Storage recording failed"
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <section className="mt-10 rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-2xl font-bold">
                Record Storage Temperature
            </h2>

            <p className="mt-2 text-sm text-slate-500">
                Register cold storage conditions on the blockchain.
            </p>

            <form
                onSubmit={handleSubmit}
                className="mt-6 space-y-5"
            >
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
                        Storage Location
                    </span>
                    <input
                        required
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Stockholm Warehouse"
                        className="mt-1 w-full rounded-lg border p-3"
                    />
                </label>

                <label className="block">
                    <span className="text-sm font-medium">
                        Temperature (°C)
                    </span>
                    <input
                        type="number"
                        required
                        step="1"
                        min="-32768"
                        max="32767"
                        value={temperature}
                        onChange={(e) =>
                            setTemperature(e.target.value)
                        }
                        placeholder="4"
                        className="mt-1 w-full rounded-lg border p-3"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                        Enter a whole number, for example 4.
                    </p>
                </label>

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-50"
                >
                    {loading
                        ? "Recording Temperature..."
                        : "Record Temperature"}
                </button>
            </form>

            {error && (
                <p
                    role="alert"
                    className="mt-4 text-sm text-red-600"
                >
                    {error}
                </p>
            )}

            {result && (
                <div className="mt-6 rounded-lg bg-emerald-50 p-4">
                    <p className="font-semibold text-emerald-800">
                        Storage temperature recorded successfully!
                    </p>

                    <p className="mt-2">
                        Batch: {result.batchId}
                    </p>

                    <p>
                        Location: {result.location}
                    </p>

                    <p>
                        Temperature: {result.temperature}°C
                    </p>

                    <p className="mt-2 break-all text-xs">
                        Transaction: {result.hash}
                    </p>
                </div>
            )}
        </section>
    );
}
