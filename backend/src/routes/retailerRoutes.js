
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
    "/receipts/prepare",
    requireAuth,
    requireRole("Retailer"),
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

        // 2. Validate contract address
        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!contractAddress || !isAddress(contractAddress)) {
            return res.status(503).json({
                error: "Blockchain contract is not configured",
            });
        }

        const id = batchId.trim();
        const description = details.trim();
        const stage = "Retail";

        const retailer = getAddress(req.auth.walletAddress);
        const address = getAddress(contractAddress);

        try {
            const client = getBlockchainClient();

            // 3. Read batch information
            const batch = await client.readContract({
                address,
                abi: foodTraceAbi,
                functionName: "getBatch",
                args: [id],
            });

            // 4. Check current custody
            if (
                getAddress(batch.currentCustodian) !== retailer
            ) {
                return res.status(403).json({
                    error: "Retailer is not the current custodian",
                });
            }

            // 5. Check quality approval
            if (!batch.qualityChecked || !batch.qualityApproved) {
                return res.status(422).json({
                    error: "Product quality is not approved",
                });
            }

            // 6. Prevent duplicate Retail checkpoint via this API
            const history = await client.readContract({
                address,
                abi: foodTraceAbi,
                functionName: "getHistory",
                args: [id],
            });

            if (history.some((item) => item.stage === stage)) {
                return res.status(409).json({
                    error: "Product already received by retailer",
                });
            }

            // 7. Prepare Solidity arguments
            const args = [id, stage, description];

            // 8. Simulate transaction
            await client.simulateContract({
                address,
                abi: foodTraceAbi,
                functionName: "addCheckpoint",
                args,
                account: retailer,
            });

            // 9. Encode unsigned transaction
            const data = encodeFunctionData({
                abi: foodTraceAbi,
                functionName: "addCheckpoint",
                args,
            });

            const chainId = await client.getChainId();

            res.set("Cache-Control", "no-store");

            // 10. Return transaction for wallet signing
            return res.status(200).json({
                status: "ready_for_signature",
                batchId: id,
                stage,
                details: description,
                transaction: {
                    from: retailer,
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

            console.error("Retailer receipt error:", error);

            return res.status(503).json({
                error: "Unable to prepare retail receipt",
            });
        }
    }
);

export default router;
