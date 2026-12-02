
import { createPublicClient, http } from "viem";

export function getBlockchainClient() {
    const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;

    if (!rpcUrl) {
        throw new Error("BLOCKCHAIN_RPC_URL is missing");
    }

    return createPublicClient({
        transport: http(rpcUrl),
    });
}
