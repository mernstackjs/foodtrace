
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

const ACTOR_ROLES = [
    "Producer",
    "Processor",
    "QualityInspector",
    "ColdStorage",
    "Transporter",
    "Retailer",
];


router.post(
    "/transfers/prepare",
    requireAuth,
    requireRole(...ACTOR_ROLES),
    async (req, res) => {
        const { batchId, newCustodian } = req.body ?? {};

        if (
            typeof batchId !== "string" ||
            !batchId.trim() ||
            batchId.trim().length > 64 ||
            typeof newCustodian !== "string" ||
            !isAddress(newCustodian)
        ) {
            return res.status(400).json({
                error: "Valid batchId and newCustodian are required",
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
        const from = getAddress(req.auth.walletAddress);
        const recipient = getAddress(newCustodian);
        const address = getAddress(contractAddress);

        if (from === recipient) {
            return res.status(409).json({
                error: "Cannot transfer to the same custodian",
            });
        }

        try {
            const client = getBlockchainClient();

            // 1. Read the actual batch from blockchain
            const batch = await client.readContract({
                address,
                abi: foodTraceAbi,
                functionName: "getBatch",
                args: [id],
            });

            // 2. Only the current custodian may transfer
            if (
                getAddress(batch.currentCustodian) !== from
            ) {
                return res.status(403).json({
                    error: "Wallet is not the current custodian",
                });
            }

            // 3. Verify recipient has an actor role
            const recipientRole = Number(
                await client.readContract({
                    address,
                    abi: foodTraceAbi,
                    functionName: "roles",
                    args: [recipient],
                })
            );

            if (recipientRole < 2 || recipientRole > 7) {
                return res.status(422).json({
                    error: "Recipient has no valid supply-chain role",
                });
            }

            // 4. Retailer can receive only approved products
            if (
                recipientRole === 7 &&
                (!batch.qualityChecked || !batch.qualityApproved)
            ) {
                return res.status(422).json({
                    error: "Quality approval is required before retail",
                });
            }

            // 5. Simulate blockchain transaction
            await client.simulateContract({
                address,
                abi: foodTraceAbi,
                functionName: "transferCustody",
                args: [id, recipient],
                account: from,
            });

            // 6. Prepare unsigned transaction
            const data = encodeFunctionData({
                abi: foodTraceAbi,
                functionName: "transferCustody",
                args: [id, recipient],
            });

            const chainId = await client.getChainId();

            res.set("Cache-Control", "no-store");

            return res.status(200).json({
                status: "ready_for_signature",
                batchId: id,
                newCustodian: recipient,
                transaction: {
                    from,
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

            console.error("Custody transfer failed:", error);

            return res.status(503).json({
                error: "Unable to prepare custody transfer",
            });
        }
    }
);

export default router;
