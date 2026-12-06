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

    // TODO (Thành viên 2):
    // 1. Cài đặt hàm anchorRoot(...) để đăng ký Merkle Root mới cho datasetId.
    // 2. Cài đặt cơ chế lưu lịch sử phiên bản (Version History) khi chủ sở hữu cập nhật dữ liệu.
    // 3. Cài đặt hàm verifyAgainstDataset(bytes32 datasetId, bytes32 leafHash, ProofStep[] calldata proof).
}
