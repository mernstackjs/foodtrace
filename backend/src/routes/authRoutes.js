
import { Router } from "express";
import { randomBytes } from "node:crypto";
import { Schema, model } from "mongoose";
import { getAddress, isAddress, isHex } from "viem";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireRole } from "../middleware/requireRole.js";
import jwt from "jsonwebtoken";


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



const ROLE_NAMES = [
    "None",
    "Admin",
    "Producer",
    "Processor",
    "QualityInspector",
    "ColdStorage",
    "Transporter",
    "Retailer",
];



router.get("/me", requireAuth, async (req, res) => {

    try {
        const walletAddress = getAddress(
            req.auth.walletAddress
        );

        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (
            !contractAddress ||
            !isAddress(contractAddress)
        ) {
            return res.status(503).json({
                error: "Blockchain contract is not configured",
            });
        }

        // Read the current user role from blockchain
        const client = getBlockchainClient();

        const role = await client.readContract({
            address: getAddress(contractAddress),
            abi: foodTraceAbi,
            functionName: "roles",
            args: [walletAddress],
        });

        const roleId = Number(role);
        const roleName = ROLE_NAMES[roleId] ?? "Unknown";

        res.set("Cache-Control", "no-store");

        return res.status(200).json({
            authenticated: true,
            walletAddress,
            roleId,
            roleName,
            hasRole: roleId > 0 && roleId < ROLE_NAMES.length,
        });

    } catch (error) {
        console.error("Failed to load user profile:", error);

        return res.status(503).json({
            error: "Unable to load user profile",
        });

    }

});


router.post("/verify", async (req, res) => {
    try {
        const { walletAddress, signature } = req.body ?? {};

        // 1. Validate input
        if (
            typeof walletAddress !== "string" ||
            !isAddress(walletAddress)
        ) {
            return res.status(400).json({
                error: "Valid wallet address is required",
            });
        }

        if (
            typeof signature !== "string" ||
            !isHex(signature) ||
            signature.length > 4098
        ) {
            return res.status(400).json({
                error: "Valid signature is required",
            });
        }

        const address = getAddress(walletAddress);
        const normalizedAddress = address.toLowerCase();

        // 2. Find an active challenge in MongoDB
        const challenge = await WalletChallenge.findOne({
            walletAddress: normalizedAddress,
            expiresAt: { $gt: new Date() },
        }).lean();

        if (!challenge) {
            return res.status(401).json({
                error: "Challenge expired or not found",
            });
        }

        const client = getBlockchainClient();

        // 3. Verify that wallet signed the saved message
        let isValidSignature = false;

        try {
            isValidSignature = await client.verifyMessage({
                address,
                message: challenge.message,
                signature,
            });
        } catch {
            return res.status(401).json({
                error: "Invalid wallet signature",
            });
        }

        if (!isValidSignature) {
            return res.status(401).json({
                error: "Invalid wallet signature",
            });
        }

        // 4. Check the current blockchain role
        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!contractAddress || !isAddress(contractAddress)) {
            return res.status(500).json({
                error: "Blockchain contract is not configured",
            });
        }

        const role = await client.readContract({
            address: contractAddress,
            abi: foodTraceAbi,
            functionName: "roles",
            args: [address],
        });

        const roleId = Number(role);

        if (roleId === 0 || !ROLE_NAMES[roleId]) {
            return res.status(403).json({
                error: "Wallet has no valid FoodTrace role",
            });
        }
        const jwtSecret = process.env.JWT_SECRET;

        if (!jwtSecret || Buffer.byteLength(jwtSecret, "utf8") < 32) {
            return res.status(503).json({
                error: "JWT authentication is not configured",
            });
        }

        // 5. Atomically consume the challenge.
        // Only one request can successfully use this nonce.
        const consumedChallenge =
            await WalletChallenge.findOneAndDelete({
                walletAddress: normalizedAddress,
                message: challenge.message,
                expiresAt: { $gt: new Date() },
            });

        if (!consumedChallenge) {
            return res.status(401).json({
                error: "Challenge already used or expired",
            });
        }

        const accessToken = jwt.sign(
            {},
            jwtSecret,
            {
                algorithm: "HS256",
                subject: normalizedAddress,
                issuer: "foodtrace-api",
                audience: "foodtrace-app",
                expiresIn: "15m",
            }
        );

        // 6. Signature verified successfully
        res.set("Cache-Control", "no-store");

        return res.status(200).json({
            authenticated: true,
            verified: true,
            walletAddress: address,
            roleId,
            roleName: ROLE_NAMES[roleId],
            accessToken,
            message: "Wallet signature verified successfully",
            tokenType: "Bearer",
            expiresIn: 900,
        });
    } catch (error) {
        console.error("Wallet verification error:", error);

        return res.status(503).json({
            error: "Wallet verification service unavailable",
        });
    }
});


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

router.get(
    "/producer-only",
    requireAuth,
    requireRole("Producer"),
    (req, res) => {
        res.set("Cache-Control", "no-store");

        return res.status(200).json({
            authorized: true,
            walletAddress: req.auth.walletAddress,
            role: req.auth.roleName,
        });
    }
);
export default router;
