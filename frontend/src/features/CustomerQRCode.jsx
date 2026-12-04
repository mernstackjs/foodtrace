import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";

export default function CustomerQRCode() {
    const [batchId, setBatchId] = useState("");
    const [baseUrl, setBaseUrl] = useState(
        window.location.origin
    );
    const [qrUrl, setQrUrl] = useState("");
    const [productName, setProductName] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function handleGenerate(event) {
        event.preventDefault();

        setLoading(true);
        setError("");
        setQrUrl("");
        setProductName("");

        try {
            const id = batchId.trim();

            if (!id) {
                throw new Error("Batch ID is required");
            }

            const site = new URL(baseUrl.trim());

            if (!["http:", "https:"].includes(site.protocol)) {
                throw new Error("Enter a valid website URL");
            }

            // Verify that the batch exists on blockchain
            const response = await fetch(
                `/api/batches/${encodeURIComponent(id)}`
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Could not load batch"
                );
            }

            // Only generate a customer QR for received products
            const received = data.history?.some(
                (event) => event.stage === "Retail"
            );

            if (!received || !data.batch?.qualityApproved) {
                throw new Error(
                    "Batch must be approved and received by retailer"
                );
            }

            const url =
                `${site.origin}/product/${encodeURIComponent(id)}`;

            setProductName(data.batch.productName);
            setQrUrl(url);
        } catch (err) {
            setError(err.message || "QR Code generation failed");
        } finally {
            setLoading(false);
        }
    }

    return (
        <section className="mt-10 rounded-xl border
                        border-slate-200 bg-white p-6">
            <h2 className="text-2xl font-bold">
                Customer QR Code
            </h2>

            <p className="mt-2 text-sm text-slate-500">
                Generate a QR Code for a product received
                at your store.
            </p>

            <form
                onSubmit={handleGenerate}
                className="mt-6 space-y-4"
            >
                <label className="block">
                    <span className="text-sm font-medium">
                        Batch ID
                    </span>

                    <input
                        required
                        value={batchId}
                        onChange={(e) => {
                            setBatchId(e.target.value);
                            setQrUrl("");
                        }}
                        placeholder="CHK-2026-002"
                        className="mt-1 w-full rounded-lg border p-3"
                    />
                </label>

                <label className="block">
                    <span className="text-sm font-medium">
                        Customer Website URL
                    </span>

                    <input
                        required
                        type="url"
                        value={baseUrl}
                        onChange={(e) => {
                            setBaseUrl(e.target.value);
                            setQrUrl("");
                        }}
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
                    {loading ? "Generating..." : "Generate QR Code"}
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

            {qrUrl && (
                <div className="mt-8 flex flex-col items-center
                        gap-4 rounded-xl bg-slate-50 p-6">
                    <h3 className="text-lg font-semibold">
                        {productName}
                    </h3>

                    <div className="rounded-xl bg-white p-4">
                        <QRCodeSVG
                            value={qrUrl}
                            size={220}
                            level="H"
                            marginSize={4}
                        />
                    </div>

                    <p className="text-sm font-medium">
                        {batchId.trim()}
                    </p>

                    <a
                        href={qrUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-center text-sm
                       text-emerald-700 underline"
                    >
                        {qrUrl}
                    </a>

                    <p className="text-center text-xs text-slate-500">
                        Scan to view product information.
                        No wallet required.
                    </p>
                </div>
            )}
        </section>
    );
}
