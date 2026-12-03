
import { Router } from "express";
import {
    BaseError,
    ContractFunctionRevertedError,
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
    "/batches/prepare",
    requireAuth,
    requireRole("Producer"),
    async (req, res) => {
        const { batchId, productName, origin } = req.body ?? {};

        // 1. Validate input
        const fields = [
            [batchId, 64],
            [productName, 120],
            [origin, 120],
        ];

        if (
            fields.some(
                ([value, maxLength]) =>
                    typeof value !== "string" ||
                    !value.trim() ||
                    value.trim().length > maxLength
            )
        ) {
            return res.status(400).json({
                error: "Invalid batchId, productName or origin",
            });
        }

        const args = [
            batchId.trim(),
            productName.trim(),
            origin.trim(),
        ];

        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!contractAddress || !isAddress(contractAddress)) {
            return res.status(503).json({
                error: "Contract is not configured",
            });
        }

        try {
            // 2. Get the authenticated Producer wallet
            const producerAddress = getAddress(
                req.auth.walletAddress
            );

            const address = getAddress(contractAddress);
            const client = getBlockchainClient();

            // 3. Simulate the real Solidity transaction
            // This checks the contract's rules without writing.
            await client.simulateContract({
                address,
                abi: foodTraceAbi,
                functionName: "createBatch",
                args,
                account: producerAddress,
            });

            // 4. Encode unsigned transaction data
            const data = encodeFunctionData({
                abi: foodTraceAbi,
                functionName: "createBatch",
                args,
            });

            const chainId = await client.getChainId();

            // 5. Return the transaction for wallet signing
            res.set("Cache-Control", "no-store");

            return res.status(200).json({
                status: "ready_for_signature",
                batchId: args[0],
                productName: args[1],
                origin: args[2],
                transaction: {
                    from: producerAddress,
                    to: address,
                    data,
                    chainId,
                },
            });

        } catch (error) {
            console.error("Create batch preparation failed:", error);

            const reverted =
                error instanceof BaseError
                    ? error.walk(
                        (cause) =>
                            cause instanceof ContractFunctionRevertedError
                    )
                    : null;

            if (reverted instanceof ContractFunctionRevertedError) {
                const reason = reverted.reason || "";

                return res.status(
                    reason.includes("Batch already exists") ? 409 : 422
                ).json({
                    error: reason.includes("Batch already exists")
                        ? "Batch already exists"
                        : "Blockchain rejected batch creation",
                });
            }

            return res.status(503).json({
                error: "Unable to prepare blockchain transaction",
            });
        }
    }
);

export default router;
