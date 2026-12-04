import { useEffect, useState } from "react";
import { useParams } from "react-router";
import ProductHistoryTimeline from "../components/ProductHistoryTimeline.jsx";

export default function CustomerProductPage() {
    const { batchId } = useParams();

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();

        async function loadProduct() {
            setLoading(true);
            setError("");
            setData(null);

            try {
                const response = await fetch(
                    `/api/batches/${encodeURIComponent(batchId)}`,
                    { signal: controller.signal }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.error || "Unable to load product"
                    );
                }

                setData(result);
            } catch (err) {
                if (err.name !== "AbortError") {
                    setError(err.message || "Request failed");
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadProduct();

        return () => controller.abort();
    }, [batchId]);

    return (
        <main className="mx-auto max-w-3xl px-6 py-12">
            <div className="mb-8 text-center">
                <h1 className="text-3xl font-bold text-emerald-700">
                    FoodTrace
                </h1>

                <p className="mt-2 text-slate-500">
                    Product Traceability
                </p>
            </div>

            {loading && (
                <p role="status" className="text-center">
                    Loading product...
                </p>
            )}

            {error && (
                <p
                    role="alert"
                    className="rounded-lg bg-red-50 p-4 text-red-700"
                >
                    {error}
                </p>
            )}

            {data && (
                <section className="rounded-2xl border
                            border-slate-200 bg-white p-8">
                    <h2 className="text-2xl font-bold">
                        {data.batch.productName}
                    </h2>

                    <p className="mt-2 text-slate-500">
                        Batch: {data.batch.batchId}
                    </p>

                    <div className="mt-8 space-y-5">
                        <div>
                            <p className="text-sm text-slate-500">
                                Country of Origin
                            </p>
                            <p className="font-semibold">
                                {data.batch.origin}
                            </p>
                        </div>

                        <div>
                            <p className="text-sm text-slate-500">
                                Quality Inspection
                            </p>
                            <p className="font-semibold">
                                {data.batch.qualityApproved
                                    ? "Approved"
                                    : data.batch.qualityChecked
                                        ? "Rejected"
                                        : "Not checked"}
                            </p>
                        </div>

                        <div>
                            <p className="text-sm text-slate-500">
                                Retail Status
                            </p>
                            <p className="font-semibold">
                                {data.history.some(
                                    (event) => event.stage === "Retail"
                                )
                                    ? "Received at store"
                                    : "Not yet received"}
                            </p>
                        </div>

                        <div>
                            <p className="text-sm text-slate-500">
                                Recorded Supply Chain Events
                            </p>
                            <p className="font-semibold">
                                {data.history.length}
                            </p>
                        </div>
                    </div>

                    <p className="mt-8 border-t pt-5 text-sm
                        text-slate-500">
                        This information was retrieved from
                        the FoodTrace blockchain.
                    </p>
                </section>
            )}
            {data && (
                <ProductHistoryTimeline history={data.history} />
            )}
        </main>
    );
}
