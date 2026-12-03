
import { Router } from "express";
import {
    encodeFunctionData,
    getAddress,
    isAddress,
} from "viem";

import { requireAuth } from "../middleware/requireAuth.js";
import { requireRole } from "../middleware/requireRole.js";
import { getBlockchainClient } from "../config/blockchain.js";
import foodTraceAbi from "../abi/foodtraceAbi.json" with { type: "json" };

const router = Router();


router.post(
    "/checkpoints/prepare",
    requireAuth,
    requireRole("Processor"),
    async (req, res) => {
        const { batchId, details } = req.body ?? {};

        // 1. Validate input
        if (
            typeof batchId !== "string" ||
            !batchId.trim() ||
            batchId.trim().length > 64 ||
            typeof details !== "string" ||
            !details.trim() ||
            details.trim().length > 500
        ) {
            return res.status(400).json({
                error: "Valid batchId and details are required",
            });
        }

        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!contractAddress || !isAddress(contractAddress)) {
            return res.status(503).json({
                error: "Blockchain contract is not configured",
            });
        }

        const id = batchId.trim();
        const description = details.trim();
        const stage = "Processing";

        const address = getAddress(contractAddress);
        const processor = getAddress(req.auth.walletAddress);

        try {
            const client = getBlockchainClient();

            // 2. Read batch information
            const batch = await client.readContract({
                address,
                abi: foodTraceAbi,
                functionName: "getBatch",
                args: [id],
            });

            // 3. Check current custody
            if (
                getAddress(batch.currentCustodian) !== processor
            ) {
                return res.status(403).json({
                    error: "Processor is not the current custodian",
                });
            }

            // 4. Prevent repeated Processing in this API
            const history = await client.readContract({
                address,
                abi: foodTraceAbi,
                functionName: "getHistory",
                args: [id],
            });

            if (history.some((item) => item.stage === stage)) {
                return res.status(409).json({
                    error: "Processing already recorded",
                });
            }

            // 5. Simulate the Solidity function
            const args = [id, stage, description];

            await client.simulateContract({
                address,
                abi: foodTraceAbi,
                functionName: "addCheckpoint",
                args,
                account: processor,
            });

            // 6. Prepare unsigned transaction
            const data = encodeFunctionData({
                abi: foodTraceAbi,
                functionName: "addCheckpoint",
                args,
            });

            const chainId = await client.getChainId();

            res.set("Cache-Control", "no-store");

            return res.status(200).json({
                status: "ready_for_signature",
                batchId: id,
                stage,
                details: description,
                transaction: {
                    from: processor,
                    to: address,
                    data,
                    chainId,
                },
            });

        } catch (error) {
            const message = [
                error?.shortMessage,
                error?.message,
            ].filter(Boolean).join(" ");

            if (message.includes("Batch not found")) {
                return res.status(404).json({
                    error: "Batch not found",
                });
            }

            console.error("Processing checkpoint error:", error);

            return res.status(503).json({
                error: "Unable to prepare processing checkpoint",
            });
        }
    }
);

export default router;
