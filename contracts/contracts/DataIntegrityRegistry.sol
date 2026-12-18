// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title DataIntegrityRegistry
 * @notice Hợp đồng thông minh lưu trữ bất biến Merkle Root và xác thực Merkle Proof On-chain.
 * @dev Phụ trách: Thành viên 2 — Tuân thủ chuẩn SHA-256 + Domain Separation (Mục 3 README.md).
 */
contract DataIntegrityRegistry {
    struct ProofStep {
        bytes32 siblingHash;
        bool isLeft; // true nếu sibling nằm bên trái, false nếu nằm bên phải
    }

    struct DatasetRecord {
        bytes32 merkleRoot;
        string datasetName;
        uint256 totalLeaves;
        uint256 chunkSize;
        address uploader;
        uint256 version;
        uint256 anchoredAt;
        bool exists;
    }

    mapping(bytes32 => DatasetRecord) public records;
    mapping(bytes32 => DatasetRecord[]) private versionHistory;

    error InvalidDatasetId();
    error InvalidMerkleRoot();
    error EmptyDatasetName();
    error InvalidTotalLeaves();
    error UnauthorizedUploader(address caller, address owner);
    error DatasetNotFound(bytes32 datasetId);

    event RootAnchored(
        bytes32 indexed datasetId,
        bytes32 indexed merkleRoot,
        string datasetName,
        address indexed uploader,
        uint256 version
    );

    /**
     * @notice Băm nút lá với tiền tố 0x00: SHA256(0x00 || data)
     */
    function hashLeaf(bytes memory data) public pure returns (bytes32) {
        return sha256(abi.encodePacked(bytes1(0x00), data));
    }

    /**
     * @notice Băm nút nhánh với tiền tố 0x01: SHA256(0x01 || left || right)
     */
    function hashInternal(bytes32 left, bytes32 right) public pure returns (bytes32) {
        return sha256(abi.encodePacked(bytes1(0x01), left, right));
    }

    /**
     * @notice Xác thực bằng chứng bao hàm Merkle Proof trực tiếp trên chuỗi khối (0 Gas khi gọi view/pure)
     */
    function verifyInclusionProof(
        bytes32 leafHash,
        ProofStep[] calldata proof,
        bytes32 expectedRoot
    ) public pure returns (bool) {
        bytes32 computedHash = leafHash;
        for (uint256 i = 0; i < proof.length; i++) {
            if (proof[i].isLeft) {
                computedHash = hashInternal(proof[i].siblingHash, computedHash);
            } else {
                computedHash = hashInternal(computedHash, proof[i].siblingHash);
            }
        }
        return computedHash == expectedRoot;
    }

    /**
     * @notice Đăng ký Merkle Root mới hoặc cập nhật phiên bản mới cho datasetId (chỉ chủ sở hữu ban đầu).
     */
    function anchorRoot(
        bytes32 datasetId,
        bytes32 merkleRoot,
        string calldata datasetName,
        uint256 totalLeaves,
        uint256 chunkSize
    ) external returns (uint256 version) {
        if (datasetId == bytes32(0)) revert InvalidDatasetId();
        if (merkleRoot == bytes32(0)) revert InvalidMerkleRoot();
        if (bytes(datasetName).length == 0) revert EmptyDatasetName();
        if (totalLeaves == 0) revert InvalidTotalLeaves();

        DatasetRecord storage current = records[datasetId];
        if (current.exists) {
            if (current.uploader != msg.sender) {
                revert UnauthorizedUploader(msg.sender, current.uploader);
            }
            version = current.version + 1;
        } else {
            version = 1;
        }

        DatasetRecord memory record = DatasetRecord({
            merkleRoot: merkleRoot,
            datasetName: datasetName,
            totalLeaves: totalLeaves,
            chunkSize: chunkSize,
            uploader: msg.sender,
            version: version,
            anchoredAt: block.timestamp,
            exists: true
        });

        records[datasetId] = record;
        versionHistory[datasetId].push(record);

        emit RootAnchored(datasetId, merkleRoot, datasetName, msg.sender, version);
    }

    /**
     * @notice Lấy bản ghi hiện tại của datasetId.
     */
    function getRecord(bytes32 datasetId) external view returns (DatasetRecord memory) {
        if (!records[datasetId].exists) revert DatasetNotFound(datasetId);
        return records[datasetId];
    }

    /**
     * @notice Lấy toàn bộ lịch sử các phiên bản đã neo của datasetId.
     */
    function getVersionHistory(bytes32 datasetId) external view returns (DatasetRecord[] memory) {
        return versionHistory[datasetId];
    }

    /**
     * @notice Lấy số lượng phiên bản của datasetId.
     */
    function getVersionCount(bytes32 datasetId) external view returns (uint256) {
        return versionHistory[datasetId].length;
    }

    /**
     * @notice Xác thực Merkle Proof trực tiếp dựa trên Merkle Root đang lưu on-chain của datasetId.
     */
    function verifyAgainstDataset(
        bytes32 datasetId,
        bytes32 leafHash,
        ProofStep[] calldata proof
    ) external view returns (bool) {
        if (!records[datasetId].exists) revert DatasetNotFound(datasetId);
        return verifyInclusionProof(leafHash, proof, records[datasetId].merkleRoot);
    }
}
