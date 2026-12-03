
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

// POST /api/storage/temperatures/prepare
router.post(
    "/temperatures/prepare",
    requireAuth,
    requireRole("ColdStorage"),
    async (req, res) => {
        const {
            batchId,
            location,
            temperatureCelsius,
        } = req.body ?? {};

        // 1. Validate input
        if (
            typeof batchId !== "string" ||
            !batchId.trim() ||
            batchId.trim().length > 64 ||
            typeof location !== "string" ||
            !location.trim() ||
            location.trim().length > 120 ||
            !Number.isInteger(temperatureCelsius) ||
            temperatureCelsius < -32768 ||
            temperatureCelsius > 32767
        ) {
            return res.status(400).json({
                error: "Invalid batchId, location or temperatureCelsius",
            });
        }

        // 2. Validate contract
        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!contractAddress || !isAddress(contractAddress)) {
            return res.status(503).json({
                error: "Blockchain contract is not configured",
            });
        }

        const id = batchId.trim();
        const storageLocation = location.trim();
        const storageWallet = getAddress(
            req.auth.walletAddress
        );
        const address = getAddress(contractAddress);

        try {
            const client = getBlockchainClient();

            // 3. Read batch
            const batch = await client.readContract({
                address,
                abi: foodTraceAbi,
                functionName: "getBatch",
                args: [id],
            });

            // 4. Check custody
            if (
                getAddress(batch.currentCustodian) !== storageWallet
            ) {
                return res.status(403).json({
                    error: "Storage wallet is not the current custodian",
                });
            }

            // 5. Require approved quality
            if (!batch.qualityChecked || !batch.qualityApproved) {
                return res.status(422).json({
                    error: "Quality approval is required",
                });
            }

            // 6. Prepare contract arguments
            const args = [
                id,
                storageLocation,
                temperatureCelsius,
            ];

            // 7. Simulate transaction
            await client.simulateContract({
                address,
                abi: foodTraceAbi,
                functionName: "addColdStorage",
                args,
                account: storageWallet,
            });

            // 8. Encode unsigned transaction
            const data = encodeFunctionData({
                abi: foodTraceAbi,
                functionName: "addColdStorage",
                args,
            });

            const chainId = await client.getChainId();

            // 9. Return transaction for wallet signing
            res.set("Cache-Control", "no-store");

            return res.status(200).json({
                status: "ready_for_signature",
                batchId: id,
                stage: "Cold Storage",
                location: storageLocation,
                temperatureCelsius,
                transaction: {
                    from: storageWallet,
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

            console.error("Cold Storage error:", error);

            return res.status(503).json({
                error: "Unable to prepare cold storage transaction",
            });
        }
    }
);

export default router;
