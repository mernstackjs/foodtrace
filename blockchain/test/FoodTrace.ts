import { test } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";

test("Producer can create a batch", async () => {
    const { viem } = await network.create();

    const [admin, producer, outsider] =
        await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    // Admin assigns Producer role (enum value 2).
    await foodTrace.write.assignRole([
        producer.account.address,
        2,
    ]);

    // Producer creates a chicken batch.
    await foodTrace.write.createBatch(
        ["CHK-2026-001", "Chicken Breast", "Sweden"],
        { account: producer.account }
    );

    const batch = await foodTrace.read.getBatch([
        "CHK-2026-001",
    ]);

    assert.equal(batch.productName, "Chicken Breast");
    assert.equal(batch.origin, "Sweden");
    assert.equal(
        batch.currentCustodian.toLowerCase(),
        producer.account.address.toLowerCase()
    );

    // A wallet without the Producer role cannot create a batch.
    await viem.assertions.revertWith(
        foodTrace.write.createBatch(
            ["CHK-2026-002", "Chicken Breast", "Sweden"],
            { account: outsider.account }
        ),
        "Wrong role"
    );
});


test("Quality Inspector can approve a batch", async () => {
    const { viem } = await network.create();

    const [, producer, inspector] =
        await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    // Step 1: Assign roles
    await foodTrace.write.assignRole([
        producer.account.address,
        2, // Producer
    ]);

    await foodTrace.write.assignRole([
        inspector.account.address,
        4, // QualityInspector
    ]);

    // Step 2: Producer creates a batch
    await foodTrace.write.createBatch(
        ["CHK-2026-001", "Chicken", "Sweden"],
        { account: producer.account }
    );

    // Step 3: Producer transfers custody
    await foodTrace.write.transferCustody(
        ["CHK-2026-001", inspector.account.address],
        { account: producer.account }
    );

    // Step 4: Inspector approves quality
    await foodTrace.write.addQualityCheck(
        [
            "CHK-2026-001",
            true,
            "Chicken inspected and approved",
        ],
        { account: inspector.account }
    );

    // Step 5: Verify batch
    const batch = await foodTrace.read.getBatch([
        "CHK-2026-001",
    ]);

    assert.equal(batch.qualityChecked, true);
    assert.equal(batch.qualityApproved, true);

    // Step 6: Verify blockchain history
    const history = await foodTrace.read.getHistory([
        "CHK-2026-001",
    ]);

    assert.equal(history.length, 3);
    assert.equal(history[2].stage, "Quality Approved");
});


test("Cold Storage can record temperature", async () => {
    const { viem } = await network.create();

    const [, producer, coldStorage] =
        await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    // Step 1: Assign roles
    await foodTrace.write.assignRole([
        producer.account.address,
        2, // Producer
    ]);

    await foodTrace.write.assignRole([
        coldStorage.account.address,
        5, // ColdStorage
    ]);

    // Step 2: Producer creates a batch
    await foodTrace.write.createBatch(
        ["CHK-2026-003", "Chicken", "Sweden"],
        { account: producer.account }
    );

    // Step 3: Storage cannot update before transfer
    await viem.assertions.revertWith(
        foodTrace.write.addColdStorage(
            ["CHK-2026-003", "Stockholm warehouse", -2],
            { account: coldStorage.account }
        ),
        "Not current custodian"
    );

    // Step 4: Producer transfers custody
    await foodTrace.write.transferCustody(
        ["CHK-2026-003", coldStorage.account.address],
        { account: producer.account }
    );

    // Step 5: Cold Storage records temperature
    await foodTrace.write.addColdStorage(
        ["CHK-2026-003", "Stockholm warehouse", -2],
        { account: coldStorage.account }
    );

    // Step 6: Read blockchain history
    const history = await foodTrace.read.getHistory([
        "CHK-2026-003",
    ]);

    // Step 7: Verify saved data
    assert.equal(history.length, 3);
    assert.equal(history[2].stage, "Cold Storage");
    assert.equal(history[2].details, "Stockholm warehouse");
    assert.equal(Number(history[2].temperatureCelsius), -2);

    assert.equal(
        history[2].actor.toLowerCase(),
        coldStorage.account.address.toLowerCase()
    );
});



test("Transporter can record a checkpoint", async () => {
    const { viem } = await network.create();
    const [, producer, transporter] = await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    await foodTrace.write.assignRole([
        producer.account.address,
        2,
    ]);

    await foodTrace.write.assignRole([
        transporter.account.address,
        6,
    ]);

    await foodTrace.write.createBatch(
        ["CHK-004", "Chicken", "Sweden"],
        { account: producer.account }
    );

    await foodTrace.write.transferCustody(
        ["CHK-004", transporter.account.address],
        { account: producer.account }
    );

    await foodTrace.write.addCheckpoint(
        ["CHK-004", "Transport", "Transported to Stockholm"],
        { account: transporter.account }
    );

    const history = await foodTrace.read.getHistory(["CHK-004"]);

    assert.equal(history.length, 3);
    assert.equal(history[2].stage, "Transport");
    assert.equal(history[2].details, "Transported to Stockholm");
});



test("Retailer cannot receive an unapproved batch", async () => {
    const { viem } = await network.create();
    const [, producer, retailer] = await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    await foodTrace.write.assignRole([
        producer.account.address,
        2,
    ]);

    await foodTrace.write.assignRole([
        retailer.account.address,
        7,
    ]);

    await foodTrace.write.createBatch(
        ["CHK-005", "Chicken", "Sweden"],
        { account: producer.account }
    );

    await viem.assertions.revertWith(
        foodTrace.write.transferCustody(
            ["CHK-005", retailer.account.address],
            { account: producer.account }
        ),
        "Quality approval required"
    );

    const batch = await foodTrace.read.getBatch(["CHK-005"]);

    assert.equal(batch.qualityChecked, false);
    assert.equal(batch.qualityApproved, false);
    assert.equal(
        batch.currentCustodian.toLowerCase(),
        producer.account.address.toLowerCase()
    );
});



test("Rejected batch cannot reach Retailer", async () => {
    const { viem } = await network.create();
    const [, producer, inspector, retailer] =
        await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    await foodTrace.write.assignRole([
        producer.account.address,
        2,
    ]);

    await foodTrace.write.assignRole([
        inspector.account.address,
        4,
    ]);

    await foodTrace.write.assignRole([
        retailer.account.address,
        7,
    ]);

    await foodTrace.write.createBatch(
        ["CHK-006", "Chicken", "Sweden"],
        { account: producer.account }
    );

    await foodTrace.write.transferCustody(
        ["CHK-006", inspector.account.address],
        { account: producer.account }
    );

    await foodTrace.write.addQualityCheck(
        ["CHK-006", false, "Quality inspection failed"],
        { account: inspector.account }
    );

    await viem.assertions.revertWith(
        foodTrace.write.transferCustody(
            ["CHK-006", retailer.account.address],
            { account: inspector.account }
        ),
        "Quality approval required"
    );

    const batch = await foodTrace.read.getBatch(["CHK-006"]);

    assert.equal(batch.qualityChecked, true);
    assert.equal(batch.qualityApproved, false);
});



test("Complete FoodTrace supply chain works", async () => {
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

    const foodTrace = await viem.deployContract("FoodTrace");

    const batchId = "CHK-2026-001";

    // Assign actor roles
    await foodTrace.write.assignRole([
        producer.account.address, 2,
    ]);

    await foodTrace.write.assignRole([
        processor.account.address, 3,
    ]);

    await foodTrace.write.assignRole([
        inspector.account.address, 4,
    ]);

    await foodTrace.write.assignRole([
        storage.account.address, 5,
    ]);

    await foodTrace.write.assignRole([
        transporter.account.address, 6,
    ]);

    await foodTrace.write.assignRole([
        retailer.account.address, 7,
    ]);

    // 1. Producer
    await foodTrace.write.createBatch(
        [batchId, "Chicken", "Stockholm, Sweden"],
        { account: producer.account }
    );

    // 2. Processor
    await foodTrace.write.transferCustody(
        [batchId, processor.account.address],
        { account: producer.account }
    );

    await foodTrace.write.addCheckpoint(
        [batchId, "Processing", "Chicken processed and packed"],
        { account: processor.account }
    );

    // 3. Quality Inspector
    await foodTrace.write.transferCustody(
        [batchId, inspector.account.address],
        { account: processor.account }
    );

    await foodTrace.write.addQualityCheck(
        [batchId, true, "Quality approved"],
        { account: inspector.account }
    );

    // 4. Cold Storage
    await foodTrace.write.transferCustody(
        [batchId, storage.account.address],
        { account: inspector.account }
    );

    await foodTrace.write.addColdStorage(
        [batchId, "Stockholm warehouse", -2],
        { account: storage.account }
    );

    // 5. Transporter
    await foodTrace.write.transferCustody(
        [batchId, transporter.account.address],
        { account: storage.account }
    );

    await foodTrace.write.addCheckpoint(
        [batchId, "Transport", "Delivered to retailer"],
        { account: transporter.account }
    );

    // 6. Retailer
    await foodTrace.write.transferCustody(
        [batchId, retailer.account.address],
        { account: transporter.account }
    );

    await foodTrace.write.addCheckpoint(
        [batchId, "Retail", "Available in store"],
        { account: retailer.account }
    );

    // Verify batch
    const batch = await foodTrace.read.getBatch([batchId]);

    assert.equal(batch.batchId, batchId);
    assert.equal(batch.productName, "Chicken");
    assert.equal(batch.qualityChecked, true);
    assert.equal(batch.qualityApproved, true);

    assert.equal(
        batch.currentCustodian.toLowerCase(),
        retailer.account.address.toLowerCase()
    );

    // Verify complete history
    const history = await foodTrace.read.getHistory([batchId]);

    assert.equal(history.length, 11);
    assert.equal(history[0].stage, "Production");
    assert.equal(history[2].stage, "Processing");
    assert.equal(history[4].stage, "Quality Approved");
    assert.equal(history[6].stage, "Cold Storage");
    assert.equal(history[8].stage, "Transport");
    assert.equal(history[10].stage, "Retail");
});



test("Old custodian cannot add checkpoints", async () => {
    const { viem } = await network.create();
    const [, producer, processor] = await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    await foodTrace.write.assignRole([
        producer.account.address, 2,
    ]);

    await foodTrace.write.assignRole([
        processor.account.address, 3,
    ]);

    await foodTrace.write.createBatch(
        ["CHK-008", "Chicken", "Sweden"],
        { account: producer.account }
    );

    await foodTrace.write.transferCustody(
        ["CHK-008", processor.account.address],
        { account: producer.account }
    );

    await viem.assertions.revertWith(
        foodTrace.write.addCheckpoint(
            ["CHK-008", "Production", "Unauthorized update"],
            { account: producer.account }
        ),
        "Not current custodian"
    );
});



test("Only Admin can assign roles", async () => {
    const { viem } = await network.create();
    const [, producer, outsider] = await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    await viem.assertions.revertWith(
        foodTrace.write.assignRole(
            [producer.account.address, 2],
            { account: outsider.account }
        ),
        "Wrong role"
    );
});



test("Duplicate batch IDs are rejected", async () => {
    const { viem } = await network.create();
    const [, producer] = await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    await foodTrace.write.assignRole([
        producer.account.address, 2,
    ]);

    await foodTrace.write.createBatch(
        ["CHK-010", "Chicken", "Sweden"],
        { account: producer.account }
    );

    await viem.assertions.revertWith(
        foodTrace.write.createBatch(
            ["CHK-010", "Chicken", "Sweden"],
            { account: producer.account }
        ),
        "Batch already exists"
    );
});



test("Cannot transfer custody to unregistered wallet", async () => {
    const { viem } = await network.create();
    const [, producer, outsider] = await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    await foodTrace.write.assignRole([
        producer.account.address, 2,
    ]);

    await foodTrace.write.createBatch(
        ["CHK-011", "Chicken", "Sweden"],
        { account: producer.account }
    );

    await viem.assertions.revertWith(
        foodTrace.write.transferCustody(
            ["CHK-011", outsider.account.address],
            { account: producer.account }
        ),
        "Recipient has no valid role"
    );
});



test("Only Quality Inspector can perform quality check", async () => {
    const { viem } = await network.create();
    const [, producer] = await viem.getWalletClients();

    const foodTrace = await viem.deployContract("FoodTrace");

    await foodTrace.write.assignRole([
        producer.account.address, 2,
    ]);

    await foodTrace.write.createBatch(
        ["CHK-012", "Chicken", "Sweden"],
        { account: producer.account }
    );

    await viem.assertions.revertWith(
        foodTrace.write.addQualityCheck(
            ["CHK-012", true, "Fake approval"],
            { account: producer.account }
        ),
        "Wrong role"
    );
});
