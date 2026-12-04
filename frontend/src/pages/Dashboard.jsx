import { useAuth } from "../context/AuthContext.jsx";
import CreateBatchForm from "../features/CreateBatchForm.jsx";
import TransferCustodyForm, { CUSTODY_ROLES } from "../features/TransferCustodyForm.jsx";
import ProcessingCheckpointForm from "../features/ProcessingCheckpointForm.jsx";
import QualityInspectionForm from "../features/QualityInspectionForm.jsx";
import ColdStorageForm from "../features/ColdStorageForm.jsx";
import TransportCheckpointForm from "../features/TransportCheckpointForm.jsx";
import RetailerReceiptForm from "../features/RetailerReceiptForm.jsx";
import CustomerQRCode from "../features/CustomerQRCode.jsx";
import AdminRoleForm from "../features/AdminRoleForm.jsx";
const ROLE_DASHBOARDS = {
    Admin: {
        title: "Admin Dashboard",
        description: "Manage users and blockchain roles.",
        features: [
            {
                title: "Assign Roles",
                description: "Assign blockchain roles to wallets.",
            },
            {
                title: "Role Management",
                description: "Manage authorized supply chain actors.",
            },
        ],
    },

    Producer: {
        title: "Producer Dashboard",
        description: "Manage food production and batches.",
        features: [
            {
                title: "Create Batch",
                description: "Register a new food batch on blockchain.",
            },
            {
                title: "Transfer Custody",
                description: "Transfer a batch to the next actor.",
            },
            {
                title: "Batch History",
                description: "Track your registered food batches.",
            },
        ],
    },

    Processor: {
        title: "Processor Dashboard",
        description: "Manage food processing.",
        features: [
            {
                title: "Processing Checkpoint",
                description: "Record processing activities.",
            },
            {
                title: "Transfer Custody",
                description: "Transfer processed food to the next actor.",
            },
        ],
    },

    QualityInspector: {
        title: "Quality Inspector Dashboard",
        description: "Inspect and approve food quality.",
        features: [
            {
                title: "Quality Inspection",
                description: "Approve or reject a food batch.",
            },
            {
                title: "Transfer Custody",
                description: "Transfer inspected batches.",
            },
        ],
    },

    ColdStorage: {
        title: "Cold Storage Dashboard",
        description: "Monitor food storage conditions.",
        features: [
            {
                title: "Record Temperature",
                description: "Record food storage temperature.",
            },
            {
                title: "Transfer Custody",
                description: "Transfer stored batches.",
            },
        ],
    },

    Transporter: {
        title: "Transporter Dashboard",
        description: "Manage food transportation.",
        features: [
            {
                title: "Transport Checkpoint",
                description: "Record transportation details.",
            },
            {
                title: "Transfer Custody",
                description: "Deliver batches to retailers.",
            },
        ],
    },

    Retailer: {
        title: "Product History",
        description: "View complete food traceability history.",
        features: [
            {
                title: "Receive Batch",
                description: "Confirm batch receipt at the store.",
            },

            {
                title: "Customer QR Code",
                description: "Generate a QR Code for customers to view product history.",
            },
        ],
    },
};


const FEATURE_TARGETS = {
    "Assign Roles": "assign-roles",
    "Create Batch": "create-batch",
    "Transfer Custody": "transfer-custody",
    "Processing Checkpoint": "processing",
    "Quality Inspection": "quality",
    "Record Temperature": "temperature",
    "Transport Checkpoint": "transport",
    "Receive Batch": "receive-batch",
    "Customer QR Code": "customer-qr",
};

export default function Dashboard() {
    const { profile, signOut } = useAuth();

    const roleName = profile?.roleName;
    const dashboard = ROLE_DASHBOARDS[roleName];

    if (!dashboard) {
        return (
            <main className="mx-auto max-w-4xl px-6 py-12">
                <h1 className="text-2xl font-bold">
                    No Dashboard Available
                </h1>
                <p className="mt-3 text-slate-500">
                    Your wallet does not have a supported role.
                </p>
                <button
                    onClick={signOut}
                    className="mt-6 rounded-lg bg-slate-900 px-4 py-2 text-white"
                >
                    Sign Out
                </button>
            </main>
        );
    }

    return (
        <main className="mx-auto max-w-6xl px-6 py-10">
            {/* Dashboard header */}
            <div className="flex flex-wrap items-start
                      justify-between gap-5">
                <div>
                    <p className="text-sm font-semibold
                        text-emerald-700">
                        FOODTRACE
                    </p>

                    <h1 className="mt-2 text-3xl font-bold
                         text-slate-900">
                        {dashboard.title}
                    </h1>

                    <p className="mt-2 text-slate-500">
                        {dashboard.description}
                    </p>
                </div>

                <button
                    onClick={signOut}
                    className="rounded-lg border border-slate-300
                     bg-white px-5 py-2 font-medium
                     hover:bg-slate-50"
                >
                    Sign Out
                </button>
            </div>

            {/* Logged-in user information */}
            <section className="mt-8 rounded-xl border
                          border-slate-200 bg-white p-6">
                <h2 className="text-lg font-semibold">
                    Your Account
                </h2>

                <p className="mt-3 text-sm text-slate-500">
                    Wallet Address
                </p>

                <p className="break-all font-medium">
                    {profile.walletAddress}
                </p>

                <p className="mt-4 text-sm text-slate-500">
                    Blockchain Role
                </p>

                <p className="font-semibold text-emerald-700">
                    {roleName}
                </p>
            </section>

            {/* Features for the current role only */}
            <section className="mt-10">
                <h2 className="text-2xl font-bold">
                    Your Features
                </h2>

                <p className="mt-2 text-slate-500">
                    Available workflows for your blockchain role.
                </p>

                <div className="mt-6 grid gap-5
                        md:grid-cols-2 lg:grid-cols-3">
                    {dashboard.features.map((feature) => {
                        const target = FEATURE_TARGETS[feature.title];
                        return (
                            <article
                                key={feature.title}
                                className="rounded-xl border
                         border-slate-200 bg-white
                         p-6 shadow-sm"
                            >
                                <h3 className="text-lg font-semibold
                             text-emerald-800">
                                    {feature.title}
                                </h3>

                                <p className="mt-3 text-sm leading-6
                            text-slate-500">
                                    {feature.description}
                                </p>

                                {target ? (
                                    <a
                                        href={`#${target}`}
                                        className="mt-6 inline-flex rounded-lg
                     bg-emerald-700 px-4 py-2
                     text-sm font-medium text-white
                     hover:bg-emerald-800"
                                    >
                                        Open Feature ↓
                                    </a>
                                ) : (
                                    <p className="mt-6 text-xs text-slate-400">
                                        Not available in dashboard yet
                                    </p>
                                )}
                            </article>
                        )
                    })}
                </div>
            </section>
            {roleName === "Producer" && (<div id="create-batch" className="scroll-mt-24"><CreateBatchForm /> </div>)}
            {CUSTODY_ROLES.includes(roleName) && (<div id="transfer-custody" className="scroll-mt-24"> <TransferCustodyForm /> </div>)}

            {roleName === "Processor" && (
                <div id="processing" className="scroll-mt-24"> <ProcessingCheckpointForm /> </div>)}

            {roleName === "QualityInspector" && (

                <div id="quality" className="scroll-mt-24">
                    <QualityInspectionForm /></div>
            )}
            {roleName === "ColdStorage" && (
                <div id="temperature" className="scroll-mt-24">
                    <ColdStorageForm />
                </div>
            )}
            {roleName === "Transporter" && (
                <div id="transport" className="scroll-mt-24">
                    <TransportCheckpointForm />
                </div>
            )}
            {roleName === "Retailer" && (
                <div id="receive-batch" className="scroll-mt-24">
                    <RetailerReceiptForm />
                </div>
            )}

            {roleName === "Retailer" && (
                <div id="customer-qr" className="scroll-mt-24">
                    <CustomerQRCode />
                </div>
            )}
            {roleName === "Admin" && (
                <div id="assign-roles" className="scroll-mt-24">
                    <AdminRoleForm />
                </div>
            )}
        </main>
    );
}
