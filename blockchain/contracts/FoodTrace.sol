 // SPDX-License-Identifier: MIT
pragma solidity ^0.8.39;

contract FoodTrace {

    // 1. Roles
    enum Role {
        None,
        Admin,
        Producer,
        Processor,
        QualityInspector,
        ColdStorage,
        Transporter,
        Retailer
    }

    mapping(address => Role) public roles;

    // 2. Batch data
    struct Batch {
        string batchId;
        string productName;
        string origin;
        address currentCustodian;
        uint256 createdAt;
        bool qualityChecked;
        bool qualityApproved;
        bool exists;
    }

    // 3. Supply chain history
    struct Checkpoint {
        string stage;
        string details;
        address actor;
        uint256 timestamp;
        int16 temperatureCelsius;
        address recipient;
    }

    mapping(string => Batch) private batches;
    mapping(string => Checkpoint[]) private histories;

    // 4. Events
    event RoleAssigned(address indexed user, Role role);

    event BatchCreated(
        string batchId,
        address indexed producer
    );

    event CheckpointAdded(
        string batchId,
        string stage,
        address indexed actor
    );

    event QualityCheckAdded(
        string batchId,
        bool approved,
        address indexed inspector
    );

    event ColdStorageAdded(
        string batchId,
        int16 temperatureCelsius,
        address indexed actor
    );

    event CustodyTransferred(
        string batchId,
        address indexed from,
        address indexed to
    );

    // 5. Constructor
    constructor() {
        roles[msg.sender] = Role.Admin;
    }

    // 6. Permissions
    modifier onlyRole(Role requiredRole) {
        require(
            roles[msg.sender] == requiredRole,
            "Wrong role"
        );
        _;
    }

    modifier onlyCustodian(string memory batchId) {
        require(batches[batchId].exists, "Batch not found");
        require(
            batches[batchId].currentCustodian == msg.sender,
            "Not current custodian"
        );
        _;
    }

    // 7. Admin assigns roles
    function assignRole(
        address user,
        Role role
    ) external onlyRole(Role.Admin) {

        require(user != address(0), "Invalid address");
        require(
            role != Role.None && role != Role.Admin,
            "Invalid role"
        );

        roles[user] = role;

        emit RoleAssigned(user, role);
    }

    // 8. Producer creates batch
    function createBatch(
        string calldata batchId,
        string calldata productName,
        string calldata origin
    ) external onlyRole(Role.Producer) {

        require(bytes(batchId).length > 0, "Batch ID required");
        require(bytes(productName).length > 0, "Name required");
        require(bytes(origin).length > 0, "Origin required");
        require(!batches[batchId].exists, "Batch already exists");

        batches[batchId] = Batch({
            batchId: batchId,
            productName: productName,
            origin: origin,
            currentCustodian: msg.sender,
            createdAt: block.timestamp,
            qualityChecked: false,
            qualityApproved: false,
            exists: true
        });

        _addCheckpoint(
            batchId,
            "Production",
            "Batch created",
            0,
            address(0)
        );

        emit BatchCreated(batchId, msg.sender);
    }

    // 9. Add supply chain checkpoint
    function addCheckpoint(
        string calldata batchId,
        string calldata stage,
        string calldata details
    ) external onlyCustodian(batchId) {

        require(
            roles[msg.sender] != Role.None &&
            roles[msg.sender] != Role.Admin,
            "Not a supply chain actor"
        );

        require(bytes(stage).length > 0, "Stage required");

        _addCheckpoint(
            batchId,
            stage,
            details,
            0,
            address(0)
        );
    }

    // 10. Quality check
    function addQualityCheck(
        string calldata batchId,
        bool approved,
        string calldata details
    )
        external
        onlyRole(Role.QualityInspector)
        onlyCustodian(batchId)
    {
        Batch storage batch = batches[batchId];

        batch.qualityChecked = true;
        batch.qualityApproved = approved;

        _addCheckpoint(
            batchId,
            approved ? "Quality Approved" : "Quality Rejected",
            details,
            0,
            address(0)
        );

        emit QualityCheckAdded(
            batchId,
            approved,
            msg.sender
        );
    }

    // 11. Cold storage
    function addColdStorage(
        string calldata batchId,
        string calldata location,
        int16 temperatureCelsius
    )
        external
        onlyRole(Role.ColdStorage)
        onlyCustodian(batchId)
    {
        require(bytes(location).length > 0, "Location required");

        _addCheckpoint(
            batchId,
            "Cold Storage",
            location,
            temperatureCelsius,
            address(0)
        );

        emit ColdStorageAdded(
            batchId,
            temperatureCelsius,
            msg.sender
        );
    }

    // 12. Transfer batch to next actor
    function transferCustody(
        string calldata batchId,
        address newCustodian
    ) external onlyCustodian(batchId) {

        Role nextRole = roles[newCustodian];

        require(
            nextRole != Role.None && nextRole != Role.Admin,
            "Recipient has no valid role"
        );
        require(newCustodian != msg.sender, "Same custodian");

        // Retailer must receive an approved batch.
        if (nextRole == Role.Retailer) {
            require(
                batches[batchId].qualityChecked &&
                batches[batchId].qualityApproved,
                "Quality approval required"
            );
        }

        batches[batchId].currentCustodian = newCustodian;

        _addCheckpoint(
            batchId,
            "Transfer",
            "Custody transferred",
            0,
            newCustodian
        );

        emit CustodyTransferred(
            batchId,
            msg.sender,
            newCustodian
        );
    }

    // 13. Read batch information
    function getBatch(
        string calldata batchId
    ) external view returns (Batch memory) {

        require(batches[batchId].exists, "Batch not found");

        return batches[batchId];
    }

    // 14. Read complete history
    function getHistory(
        string calldata batchId
    ) external view returns (Checkpoint[] memory) {

        require(batches[batchId].exists, "Batch not found");

        return histories[batchId];
    }

    // Internal helper
    function _addCheckpoint(
        string memory batchId,
        string memory stage,
        string memory details,
        int16 temperatureCelsius,
        address recipient
    ) private {

        histories[batchId].push(
            Checkpoint({
                stage: stage,
                details: details,
                actor: msg.sender,
                timestamp: block.timestamp,
                temperatureCelsius: temperatureCelsius,
                recipient: recipient
            })
        );

        emit CheckpointAdded(
            batchId,
            stage,
            msg.sender
        );
    }
}
