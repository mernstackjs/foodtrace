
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
    "/checks/prepare",
    requireAuth,
    requireRole("QualityInspector"),
    async (req, res) => {
        const { batchId, approved, details } = req.body ?? {};

        // 1. Validate input
        if (
            typeof batchId !== "string" ||
            !batchId.trim() ||
            batchId.trim().length > 64 ||
            typeof approved !== "boolean" ||
            typeof details !== "string" ||
            !details.trim() ||
            details.trim().length > 500
        ) {
            return res.status(400).json({
                error: "Valid batchId, approved and details are required",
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

        const inspector = getAddress(req.auth.walletAddress);
        const address = getAddress(contractAddress);

        try {
            const client = getBlockchainClient();

            // 3. Read batch information from blockchain
            const batch = await client.readContract({
                address,
                abi: foodTraceAbi,
                functionName: "getBatch",
                args: [id],
            });

            // 4. Check current custody
            if (
                getAddress(batch.currentCustodian) !== inspector
            ) {
                return res.status(403).json({
                    error: "Inspector is not the current custodian",
                });
            }

            // 5. Prevent repeated quality checks through this API
            if (batch.qualityChecked) {
                return res.status(409).json({
                    error: "Quality check already completed",
                });
            }

            // 6. Prepare Solidity function arguments
            const args = [id, approved, description];

            // 7. Simulate blockchain transaction
            await client.simulateContract({
                address,
                abi: foodTraceAbi,
                functionName: "addQualityCheck",
                args,
                account: inspector,
            });

            // 8. Encode unsigned transaction
            const data = encodeFunctionData({
                abi: foodTraceAbi,
                functionName: "addQualityCheck",
                args,
            });

            const chainId = await client.getChainId();

            // 9. Return transaction for wallet signing
            res.set("Cache-Control", "no-store");

            return res.status(200).json({
                status: "ready_for_signature",
                batchId: id,
                qualityApproved: approved,
                stage: approved
                    ? "Quality Approved"
                    : "Quality Rejected",
                details: description,
                transaction: {
                    from: inspector,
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

            console.error("Quality check error:", error);

            return res.status(503).json({
                error: "Unable to prepare quality check",
            });
        }
    }
);

export default router;
