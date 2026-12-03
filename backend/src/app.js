import express from 'express'
import { model, Schema } from 'mongoose'
import { isAddress } from "viem";
import { getBlockchainClient } from "./config/blockchain.js";
import foodTraceAbi from "./abi/foodtraceAbi.json" with { type: "json" };
import authRoutes from "./routes/authRoutes.js";
import producerRoutes from "./routes/producerRoutes.js";
import custodyRoutes from "./routes/custodyRoutes.js";
import processorRoutes from "./routes/processorRoutes.js";
import qualityRoutes from "./routes/qualityRoutes.js";
import storageRoutes from "./routes/storageRoutes.js";
import transportRoutes from "./routes/transportRoutes.js";
import retailerRoutes from "./routes/retailerRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
const app = express()

app.use(express.json())
app.use(express.urlencoded({ extended: false }))
app.use("/api/admin", adminRoutes);
app.use("/api/retailer", retailerRoutes);
app.use("/api/transport", transportRoutes);
app.use("/api/storage", storageRoutes);
app.use("/api/quality", qualityRoutes);
app.use("/api/processor", processorRoutes);
app.use("/api/custody", custodyRoutes);
app.use("/api/producer", producerRoutes);
app.use("/api/auth", authRoutes);


const ROLE_NAMES = [
    "None",
    "Admin",
    "Producer",
    "Processor",
    "QualityInspector",
    "ColdStorage",
    "Transporter",
    "Retailer",
];

app.get("/api/roles/:walletAddress", async (req, res) => {
    try {
        const { walletAddress } = req.params;

        // 1. Validate wallet address
        if (!isAddress(walletAddress)) {
            return res.status(400).json({
                error: "Invalid wallet address",
            });
        }

        // 2. Get FoodTrace contract address
        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!contractAddress || !isAddress(contractAddress)) {
            return res.status(500).json({
                error: "Contract is not configured",
            });
        }

        // 3. Connect to blockchain
        const client = getBlockchainClient();

        // 4. Read role directly from smart contract
        const role = await client.readContract({
            address: contractAddress,
            abi: foodTraceAbi,
            functionName: "roles",
            args: [walletAddress],
        });

        const roleId = Number(role);
        const roleName = ROLE_NAMES[roleId];

        // 5. Return blockchain role
        return res.status(200).json({
            walletAddress,
            roleId,
            roleName,
            hasRole: roleId !== 0,
        });
    } catch (error) {
        console.error("Failed to read wallet role:", error);

        return res.status(503).json({
            error: "Unable to read blockchain role",
        });
    }
});



app.get("/api/blockchain/status", async (_req, res) => {
    try {
        const address = process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!address || !isAddress(address)) {
            return res.status(500).json({
                error: "Invalid contract address",
            });
        }

        const client = getBlockchainClient();

        const chainId = await client.getChainId();
        const blockNumber = await client.getBlockNumber();
        const bytecode = await client.getBytecode({ address });

        return res.json({
            network: "Hardhat Local",
            chainId,
            blockNumber: blockNumber.toString(),
            contractAddress: address,
            deployed: Boolean(bytecode && bytecode !== "0x"),
        });

    } catch (error) {
        console.error(error.message);

        return res.status(503).json({
            error: "Blockchain connection failed",
        });
    }
});


app.get("/api/batches/:id", async (req, res) => {
    try {
        const client = getBlockchainClient();

        const address =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        const batchId = req.params.id;

        // Read batch information from blockchain
        const batch = await client.readContract({
            address,
            abi: foodTraceAbi,
            functionName: "getBatch",
            args: [batchId],
        });

        // Read complete batch history
        const history = await client.readContract({
            address,
            abi: foodTraceAbi,
            functionName: "getHistory",
            args: [batchId],
        });

        return res.json({
            batch: {
                batchId: batch.batchId,
                productName: batch.productName,
                origin: batch.origin,
                currentCustodian: batch.currentCustodian,
                createdAt: batch.createdAt.toString(),
                qualityChecked: batch.qualityChecked,
                qualityApproved: batch.qualityApproved,
            },
            history: history.map((checkpoint) => ({
                stage: checkpoint.stage,
                details: checkpoint.details,
                actor: checkpoint.actor,
                timestamp: checkpoint.timestamp.toString(),
                temperatureCelsius:
                    Number(checkpoint.temperatureCelsius),
                recipient: checkpoint.recipient,
            })),
        });

    } catch (error) {
        const message = [
            error?.shortMessage,
            error?.message,
            error?.details
        ].filter(Boolean).join(" ");

        if (message.includes("Batch not found")) {
            return res.status(404).json({
                error: "Batch not found",
            });
        }

        console.error("Failed to get batch:", error);

        return res.status(500).json({
            error: "Failed to get batch",
        });
    }
});


const testUserSchema = new Schema({
    name: String,
    age: String
})

const TestUser = model("TestUser", testUserSchema);

app.post("/api/test-user", async (req, res) => {
    const { name, age } = req.body

    try {

        const user = await TestUser.create({
            name,
            age,
        });
        res.status(201).json({
            message: "User saved successfully",
            user,
        })
    } catch (error) {
        res.status(500).json({
            message: "server error",
            error: error.message
        })
    }
})

app.get("/api/health", (_req, res) => {
    res.status(200).json({
        message: "Api health is Oki !!!"
    })
})

export default app