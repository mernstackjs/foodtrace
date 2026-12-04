const STAGE_LABELS = {
    Production: "Production",
    Processing: "Processing",
    "Quality Approved": "Quality Approved",
    "Quality Rejected": "Quality Rejected",
    "Cold Storage": "Cold Storage",
    Transport: "Transportation",
    Retail: "Received at Retailer",
    Transfer: "Custody Transfer",
};

function formatTimestamp(timestamp) {
    const seconds = Number(timestamp);

    if (!Number.isFinite(seconds) || seconds < 0) {
        return "Date unavailable";
    }

    const date = new Date(seconds * 1000);

    if (Number.isNaN(date.getTime())) {
        return "Date unavailable";
    }

    return new Intl.DateTimeFormat("sv-SE", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(date);
}

function shortAddress(address) {
    if (
        typeof address !== "string" ||
        address.length < 14
    ) {
        return "Unknown wallet";
    }

    return `${address.slice(0, 8)}...${address.slice(-6)}`;
}

const ZERO_ADDRESS =
    "0x0000000000000000000000000000000000000000";

export default function ProductHistoryTimeline({
    history = [],
}) {
    if (!Array.isArray(history) || history.length === 0) {
        return (
            <section className="mt-10">
                <h2 className="text-2xl font-bold">
                    Product Journey
                </h2>
                <p className="mt-4 text-slate-500">
                    No recorded events found.
                </p>
            </section>
        );
    }

    return (
        <section className="mt-10 border-t border-slate-200 pt-8">
            <div className="mb-8">
                <h2 className="text-2xl font-bold text-slate-900">
                    Product Journey
                </h2>

                <p className="mt-2 text-sm text-slate-500">
                    {history.length} events recorded on the blockchain.
                </p>
            </div>

            <ol className="ml-3 border-l-2 border-emerald-200">
                {history.map((event, index) => {
                    const isTransfer = event.stage === "Transfer";
                    const isColdStorage =
                        event.stage === "Cold Storage";

                    const hasRecipient =
                        event.recipient &&
                        event.recipient.toLowerCase() !== ZERO_ADDRESS;

                    return (
                        <li
                            key={`${event.timestamp}-${index}`}
                            className="relative pb-8 pl-7 last:pb-0"
                        >
                            <span
                                aria-hidden="true"
                                className="absolute -left-[9px] top-1
                           flex h-4 w-4 items-center
                           justify-center rounded-full
                           border-4 border-white
                           bg-emerald-600 ring-1
                           ring-emerald-200"
                            />

                            <article className="rounded-xl border
                                  border-slate-200
                                  bg-slate-50 p-5">
                                <div className="flex flex-wrap items-start
                                justify-between gap-2">
                                    <h3 className="text-lg font-semibold
                                 text-slate-900">
                                        {STAGE_LABELS[event.stage] ??
                                            event.stage}
                                    </h3>

                                    <span className="rounded-full bg-emerald-100
                                   px-3 py-1 text-xs
                                   font-medium text-emerald-800">
                                        Event {index + 1}
                                    </span>
                                </div>

                                <p className="mt-2 text-sm text-slate-500">
                                    {formatTimestamp(event.timestamp)}
                                </p>

                                {event.details && (
                                    <p className="mt-4 text-sm leading-6
                                text-slate-700">
                                        {event.details}
                                    </p>
                                )}

                                {isColdStorage && (
                                    <div className="mt-4 rounded-lg bg-blue-50
                                  p-3 text-blue-900">
                                        <p className="text-xs font-medium">
                                            Recorded Storage Temperature
                                        </p>
                                        <p className="mt-1 text-xl font-bold">
                                            {event.temperatureCelsius}°C
                                        </p>
                                    </div>
                                )}

                                <div className="mt-4 border-t
                                border-slate-200 pt-3">
                                    <p className="text-xs text-slate-500">
                                        Recorded by
                                    </p>
                                    <p
                                        title={event.actor}
                                        className="mt-1 font-mono text-xs
                               text-slate-700"
                                    >
                                        {shortAddress(event.actor)}
                                    </p>

                                    {isTransfer && hasRecipient && (
                                        <div className="mt-3">
                                            <p className="text-xs text-slate-500">
                                                Transferred to
                                            </p>
                                            <p
                                                title={event.recipient}
                                                className="mt-1 font-mono text-xs
                                   text-slate-700"
                                            >
                                                {shortAddress(event.recipient)}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </article>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
