
import { Router } from "express";
import { randomBytes } from "node:crypto";
import { Schema, model } from "mongoose";
import { getAddress, isAddress } from "viem";

import { getBlockchainClient } from "../config/blockchain.js";
import foodTraceAbi from "../abi/foodtraceAbi.json" with { type: "json" };

const router = Router();


const challengeSchema = new Schema({
    walletAddress: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
    },
    message: {
        type: String,
        required: true,
    },
    expiresAt: {
        type: Date,
        required: true,
    },
});


challengeSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

export const WalletChallenge = model(
    "WalletChallenge",
    challengeSchema
);


router.post("/challenge", async (req, res) => {
    try {
        const { walletAddress } = req.body ?? {};

        if (
            typeof walletAddress !== "string" ||
            !isAddress(walletAddress)
        ) {
            return res.status(400).json({
                error: "Valid wallet address is required",
            });
        }

        const address = getAddress(walletAddress);
        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!contractAddress || !isAddress(contractAddress)) {
            return res.status(500).json({
                error: "Blockchain contract is not configured",
            });
        }

        const client = getBlockchainClient();

        // Check assigned role on the blockchain.
        const [chainId, role] = await Promise.all([
            client.getChainId(),
            client.readContract({
                address: contractAddress,
                abi: foodTraceAbi,
                functionName: "roles",
                args: [address],
            }),
        ]);

        if (Number(role) === 0) {
            return res.status(403).json({
                error: "Wallet has no FoodTrace role",
            });
        }

        const nonce = randomBytes(32).toString("hex");
        const issuedAt = new Date();
        const expiresAt = new Date(
            issuedAt.getTime() + 5 * 60 * 1000
        );

        const origin =
            process.env.AUTH_ORIGIN || "http://localhost:5173";

        // Message the wallet must sign.
        const message = [
            "Sign in to FoodTrace",
            "",
            `Origin: ${origin}`,
            `Wallet: ${address}`,
            `Chain ID: ${chainId}`,
            `Nonce: ${nonce}`,
            `Issued At: ${issuedAt.toISOString()}`,
            `Expires At: ${expiresAt.toISOString()}`,
            "",
            "This signature is for authentication only.",
            "It does not authorize a blockchain transaction.",
        ].join("\n");

        await WalletChallenge.findOneAndUpdate(
            { walletAddress: address.toLowerCase() },
            {
                $set: {
                    message,
                    expiresAt,
                },
            },
            {
                upsert: true,
                new: true,
                runValidators: true,
            }
        );

        res.set("Cache-Control", "no-store");

        return res.status(200).json({
            walletAddress: address,
            message,
            expiresAt: expiresAt.toISOString(),
        });
    } catch (error) {
        console.error("Authentication challenge error:", error);

        return res.status(503).json({
            error: "Could not create login challenge",
        });
    }
});

export default router;
