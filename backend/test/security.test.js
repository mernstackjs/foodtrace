
import test from "node:test";
import assert from "node:assert/strict";
import { createWalletClient, http } from "viem";

const API = "http://127.0.0.1:3000";

const admin =
    "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";

const batchId = "CHK-1796316545047";

async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, options);

    const data = await response.json();

    return {
        status: response.status,
        data,
    };
}

function post(body, token) {
    return {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(token
                ? { Authorization: `Bearer ${token}` }
                : {}),
        },
        body: JSON.stringify(body),
    };
}

test("FoodTrace Backend Security", async (t) => {
    await t.test("Health endpoint works", async () => {
        const result = await request("/api/health");

        assert.equal(result.status, 200);
    });

    await t.test("Blockchain is connected", async () => {
        const result = await request("/api/blockchain/status");

        assert.equal(result.status, 200);
        assert.equal(result.data.chainId, 31337);
        assert.equal(result.data.deployed, true);
    });

    await t.test("Public customer can read batch", async () => {
        const result = await request(
            `/api/batches/${batchId}`
        );

        assert.equal(result.status, 200);
        assert.equal(result.data.batch.batchId, batchId);
        assert.equal(result.data.history.length, 11);
    });

    await t.test("Reject invalid wallet address", async () => {
        const result = await request(
            "/api/auth/challenge",
            post({ walletAddress: "invalid-address" })
        );

        assert.equal(result.status, 400);
    });

    await t.test("Protected route rejects missing JWT", async () => {
        const result = await request("/api/auth/me");

        assert.equal(result.status, 401);
    });

    await t.test("Protected route rejects invalid JWT", async () => {
        const result = await request("/api/auth/me", {
            headers: {
                Authorization: "Bearer invalid-token",
            },
        });

        assert.equal(result.status, 401);
    });

    await t.test("Producer API rejects anonymous requests", async () => {
        const result = await request(
            "/api/producer/batches/prepare",
            post({
                batchId: "SECURITY-TEST",
                productName: "Chicken",
                origin: "Sweden",
            })
        );

        assert.equal(result.status, 401);
    });

    await t.test("Admin API rejects anonymous requests", async () => {
        const result = await request(
            "/api/admin/roles/prepare",
            post({
                walletAddress: admin,
                roleName: "Producer",
            })
        );

        assert.equal(result.status, 401);
    });

    await t.test("Admin JWT and role permissions", async () => {
        // 1. Get login challenge
        const challenge = await request(
            "/api/auth/challenge",
            post({ walletAddress: admin })
        );

        assert.equal(challenge.status, 200);

        // 2. Sign with unlocked LOCAL Hardhat test wallet
        const wallet = createWalletClient({
            account: admin,
            transport: http(process.env.BLOCKCHAIN_RPC_URL),
        });

        const signature = await wallet.signMessage({
            message: challenge.data.message,
        });

        // 3. Receive JWT
        const login = await request(
            "/api/auth/verify",
            post({
                walletAddress: admin,
                signature,
            })
        );

        assert.equal(login.status, 200);
        assert.equal(login.data.authenticated, true);
        assert.ok(login.data.accessToken);

        const token = login.data.accessToken;

        // 4. Authenticated profile works
        const profile = await request("/api/auth/me", {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });

        assert.equal(profile.status, 200);
        assert.equal(profile.data.authenticated, true);

        assert.equal(profile.data.roleId, 1);
        assert.equal(profile.data.roleName, "Admin");
        assert.equal(profile.data.hasRole, true);

        // 5. Admin cannot access Producer-only API
        const forbidden = await request(
            "/api/auth/producer-only",
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            }
        );

        assert.equal(forbidden.status, 403);

        // 6. Admin API rejects an invalid role
        const invalidRole = await request(
            "/api/admin/roles/prepare",
            post({
                walletAddress: admin,
                roleName: "SuperAdmin",
            }, token)
        );

        assert.equal(invalidRole.status, 400);

        // 7. Admin API rejects duplicate role assignment
        const duplicate = await request(
            "/api/admin/roles/prepare",
            post({
                walletAddress: admin,
                roleName: "Producer",
            }, token)
        );

        assert.equal(duplicate.status, 409);
    });
});
