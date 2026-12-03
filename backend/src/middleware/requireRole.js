
import { getAddress, isAddress } from "viem";

import { getBlockchainClient } from "../config/blockchain.js";
import foodTraceAbi from "../abi/foodtraceAbi.json" with { type: "json" };

// Must match the Role enum in FoodTrace.sol
const ROLE_IDS = Object.freeze({
    Admin: 1,
    Producer: 2,
    Processor: 3,
    QualityInspector: 4,
    ColdStorage: 5,
    Transporter: 6,
    Retailer: 7,
});

export function requireRole(...allowedRoles) {
    // Validate middleware configuration.
    if (
        allowedRoles.length === 0 ||
        allowedRoles.some((role) => !Object.hasOwn(ROLE_IDS, role))
    ) {
        throw new Error("Invalid FoodTrace role configuration");
    }

    return async (req, res, next) => {
        // 1. The authenticated wallet comes from requireAuth.
        const walletAddress = req.auth?.walletAddress;

        if (!walletAddress || !isAddress(walletAddress)) {
            return res.status(401).json({
                error: "Authentication required",
            });
        }

        // 2. Validate contract configuration.
        const contractAddress =
            process.env.FOODTRACE_CONTRACT_ADDRESS;

        if (!contractAddress || !isAddress(contractAddress)) {
            return res.status(503).json({
                error: "Blockchain contract is not configured",
            });
        }

        try {
            // 3. Read the wallet's current blockchain role.
            const client = getBlockchainClient();

            const role = await client.readContract({
                address: getAddress(contractAddress),
                abi: foodTraceAbi,
                functionName: "roles",
                args: [getAddress(walletAddress)],
            });

            const roleId = Number(role);

            // 4. Check whether the wallet has an allowed role.
            const permitted = allowedRoles.some(
                (roleName) => ROLE_IDS[roleName] === roleId
            );

            if (!permitted) {
                return res.status(403).json({
                    error: "Access denied: insufficient permissions",
                });
            }

            // 5. Attach the verified blockchain role.
            req.auth.roleId = roleId;
            req.auth.roleName =
                Object.keys(ROLE_IDS).find(
                    (name) => ROLE_IDS[name] === roleId
                );

            return next();
        } catch (error) {
            console.error("Role verification failed:", error);

            return res.status(503).json({
                error: "Unable to verify blockchain permissions",
            });
        }
    };
}
