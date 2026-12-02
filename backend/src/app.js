import express from 'express'
import { model, Schema } from 'mongoose'
import { isAddress } from "viem";
import { getBlockchainClient } from "./config/blockchain.js";
import foodTraceAbi from "./abi/foodtraceAbi.json" with { type: "json" };
const app = express()

app.use(express.json())
app.use(express.urlencoded({ extended: false }))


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