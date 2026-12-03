
import { Router } from "express";
import {
    encodeFunctionData,
    getAddress,
    isAddress,
    zeroAddress,
} from "viem";

import { requireAuth } from "../middleware/requireAuth.js";
import { requireRole } from "../middleware/requireRole.js";
import { getBlockchainClient } from "../config/blockchain.js";
import foodTraceAbi from "../abi/foodtraceAbi.json" with { type: "json" };

const router = Router();

// Must match the Solidity Role enum
const ROLE_IDS = Object.freeze({
    Producer: 2,
    Processor: 3,
    QualityInspector: 4,
    ColdStorage: 5,
    Transporter: 6,
    Retailer: 7,
});


router.post(
    "/roles/prepare",
    requireAuth,
    requireRole("Admin"),
    async (req, res) => {
        const { walletAddress, roleName } = req.body ?? {};

        // 1. Validate wallet address
        if (
            typeof walletAddress !== "string" ||
            !isAddress(walletAddress) ||
            getAddress(walletAddress) === zeroAddress
        ) {
            return res.status(400).json({
                error: "Valid wallet address is required",
            });
        }

        // 2. Validate requested role
        if (
            typeof roleName !== "string" ||
            !Object.hasOwn(ROLE_IDS, roleName)
        ) {
            return res.status(400).json({
                error: "Invalid FoodTrace role",
            });
        }

        // 3. Validate contract address
        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!contractAddress || !isAddress(contractAddress)) {
            return res.status(503).json({
                error: "Blockchain contract is not configured",
            });
        }

        const adminAddress = getAddress(req.auth.walletAddress);
        const targetWallet = getAddress(walletAddress);
        const contract = getAddress(contractAddress);
        const roleId = ROLE_IDS[roleName];

        try {
            const client = getBlockchainClient();

            // 4. Check whether the wallet already has a role
            const existingRole = Number(
                await client.readContract({
                    address: contract,
                    abi: foodTraceAbi,
                    functionName: "roles",
                    args: [targetWallet],
                })
            );

            // This endpoint registers new actors only.
            // It deliberately avoids changing existing roles.
            if (existingRole !== 0) {
                return res.status(409).json({
                    error: "Wallet already has a FoodTrace role",
                    existingRoleId: existingRole,
                });
            }

            // 5. Prepare Solidity arguments
            const args = [targetWallet, roleId];

            // 6. Simulate assignRole()
            await client.simulateContract({
                address: contract,
                abi: foodTraceAbi,
                functionName: "assignRole",
                args,
                account: adminAddress,
            });

            // 7. Encode unsigned transaction
            const data = encodeFunctionData({
                abi: foodTraceAbi,
                functionName: "assignRole",
                args,
            });

            const chainId = await client.getChainId();

            // 8. Return transaction for Admin wallet signing
            res.set("Cache-Control", "no-store");

            return res.status(200).json({
                status: "ready_for_signature",
                walletAddress: targetWallet,
                roleName,
                roleId,
                transaction: {
                    from: adminAddress,
                    to: contract,
                    data,
                    chainId,
                },
            });
        } catch (error) {
            console.error("Admin role assignment error:", error);

            return res.status(503).json({
                error: "Unable to prepare role assignment",
            });
        }
    }
);

export default router;
