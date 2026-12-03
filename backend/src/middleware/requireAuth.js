
import jwt from "jsonwebtoken";
import { isAddress } from "viem";

export function requireAuth(req, res, next) {
    // 1. Read Authorization header
    const authorization = req.get("Authorization");

    const match =
        typeof authorization === "string"
            ? /^Bearer ([^\s]+)$/.exec(authorization)
            : null;

    if (!match) {
        return res.status(401).json({
            error: "Missing or invalid Bearer token",
        });
    }

    // 2. Check JWT configuration
    const jwtSecret = process.env.JWT_SECRET;

    if (
        !jwtSecret ||
        Buffer.byteLength(jwtSecret, "utf8") < 32
    ) {
        return res.status(503).json({
            error: "JWT authentication is not configured",
        });
    }

    try {
        // 3. Verify token signature, expiry, issuer and audience
        const payload = jwt.verify(
            match[1],
            jwtSecret,
            {
                algorithms: ["HS256"],
                issuer: "foodtrace-api",
                audience: "foodtrace-app",
            }
        );

        // 4. Validate authenticated wallet identity
        if (
            typeof payload !== "object" ||
            typeof payload.sub !== "string" ||
            !isAddress(payload.sub)
        ) {
            return res.status(401).json({
                error: "Invalid token identity",
            });
        }

        // 5. Attach verified identity to request
        req.auth = {
            walletAddress: payload.sub.toLowerCase(),
        };

        // 6. Continue to protected endpoint
        return next();

    } catch (error) {
        if (error.name === "TokenExpiredError") {
            return res.status(401).json({
                error: "Access token expired",
            });
        }

        return res.status(401).json({
            error: "Invalid access token",
        });
    }
}
