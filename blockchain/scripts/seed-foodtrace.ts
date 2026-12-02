
import { network } from "hardhat";

const CONTRACT_ADDRESS =
    "0x5FbDB2315678afecb367f032d93F642f64180aa3";

const BATCH_ID = "CHK-2026-001";

async function main() {
    const { viem } = await network.create();

    const [
        admin,
        producer,
        processor,
        inspector,
        storage,
        transporter,
        retailer,
    ] = await viem.getWalletClients();

    const publicClient = await viem.getPublicClient();

    const bytecode = await publicClient.getBytecode({
        address: CONTRACT_ADDRESS,
    });

    if (!bytecode || bytecode === "0x") {
        throw new Error("FoodTrace contract is not deployed");
    }

    const foodTrace = await viem.getContractAt(
        "FoodTrace",
        CONTRACT_ADDRESS
    );

    console.log("Starting FoodTrace demo...");

    // 1. Assign roles
    for (const [wallet, role] of [
        [producer, 2],
        [processor, 3],
        [inspector, 4],
        [storage, 5],
        [transporter, 6],
        [retailer, 7],
    ] as const) {
        await foodTrace.write.assignRole(
            [wallet.account.address, role],
            { account: admin.account }
        );
    }

    console.log("Roles assigned");

    // 2. Producer creates chicken batch
    await foodTrace.write.createBatch(
        [BATCH_ID, "Chicken Breast", "Sweden"],
        { account: producer.account }
    );

    console.log("Chicken batch created");

    // 3. Processing
    await foodTrace.write.transferCustody(
        [BATCH_ID, processor.account.address],
        { account: producer.account }
    );

    await foodTrace.write.addCheckpoint(
        [BATCH_ID, "Processing", "Chicken processed and packed"],
        { account: processor.account }
    );

    // 4. Quality Control
    await foodTrace.write.transferCustody(
        [BATCH_ID, inspector.account.address],
        { account: processor.account }
    );

    await foodTrace.write.addQualityCheck(
        [BATCH_ID, true, "Quality approved"],
        { account: inspector.account }
    );

    // 5. Cold Storage
    await foodTrace.write.transferCustody(
        [BATCH_ID, storage.account.address],
        { account: inspector.account }
    );

    await foodTrace.write.addColdStorage(
        [BATCH_ID, "Stockholm warehouse", 4],
        { account: storage.account }
    );

    // 6. Transport
    await foodTrace.write.transferCustody(
        [BATCH_ID, transporter.account.address],
        { account: storage.account }
    );

    await foodTrace.write.addCheckpoint(
        [BATCH_ID, "Transport", "Transported to store"],
        { account: transporter.account }
    );

    // 7. Retailer
    await foodTrace.write.transferCustody(
        [BATCH_ID, retailer.account.address],
        { account: transporter.account }
    );

    await foodTrace.write.addCheckpoint(
        [BATCH_ID, "Retail", "Received at store"],
        { account: retailer.account }
    );

    // 8. Verify everything
    const batch = await foodTrace.read.getBatch([BATCH_ID]);
    const history = await foodTrace.read.getHistory([BATCH_ID]);

    console.log("FoodTrace demo completed!");
    console.log("Batch:", batch.batchId);
    console.log("Product:", batch.productName);
    console.log("Quality approved:", batch.qualityApproved);
    console.log("History records:", history.length);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
