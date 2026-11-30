import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("FoodTraceModule", (m) => {
    const foodTrace = m.contract("FoodTrace");

    return { foodTrace };
});
