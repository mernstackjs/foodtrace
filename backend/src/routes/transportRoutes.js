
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
    requireRole("Transporter"),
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
        const stage = "Transport";

        const transporter = getAddress(
            req.auth.walletAddress
        );
        const address = getAddress(contractAddress);

        try {
            const client = getBlockchainClient();

            // 3. Read batch from blockchain
            const batch = await client.readContract({
                address,
                abi: foodTraceAbi,
                functionName: "getBatch",
                args: [id],
            });

            // 4. Check current custody
            if (
                getAddress(batch.currentCustodian) !== transporter
            ) {
                return res.status(403).json({
                    error: "Transporter is not the current custodian",
                });
            }

            // 5. Check quality approval
            if (!batch.qualityChecked || !batch.qualityApproved) {
                return res.status(422).json({
                    error: "Quality approval is required",
                });
            }

            // 6. Prevent a second Transport stage via this API
            const history = await client.readContract({
                address,
                abi: foodTraceAbi,
                functionName: "getHistory",
                args: [id],
            });

            if (history.some((item) => item.stage === stage)) {
                return res.status(409).json({
                    error: "Transport already recorded",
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
                account: transporter,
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
                    from: transporter,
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

            console.error("Transport checkpoint error:", error);

            return res.status(503).json({
                error: "Unable to prepare transport checkpoint",
            });
        }
    }
);

export default router;
