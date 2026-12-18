const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DataIntegrityRegistry - Golden Test Vector", function () {
  it("Khớp 100% mã băm SHA-256 Merkle Root và Merkle Proof với Python Core", async function () {
    const Registry = await ethers.getContractFactory("DataIntegrityRegistry");
    const registry = await Registry.deploy();

    const l0 = await registry.hashLeaf(ethers.toUtf8Bytes("Block_A"));
    const l1 = await registry.hashLeaf(ethers.toUtf8Bytes("Block_B"));
    const l2 = await registry.hashLeaf(ethers.toUtf8Bytes("Block_C"));

    expect(l0).to.equal("0xb26b2a33353dfd5235b428a6fce921ed78122d9795c2b3302e370594d7cd5857");
    expect(l1).to.equal("0xa76ce2c4ff3595d95af3d78fa8a73afbd00df1d140791c41d2f16e58f028c59e");
    expect(l2).to.equal("0xf12c8529949bfff3c06895e7de7823b6cdf19250891aaea9969593461654733f");

    const expectedRoot = "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456";
    const proofForL0 = [
      { siblingHash: l1, isLeft: false },
      { siblingHash: l2, isLeft: false },
    ];

    const isValid = await registry.verifyInclusionProof(l0, proofForL0, expectedRoot);
    expect(isValid).to.equal(true);
  });
});

describe("DataIntegrityRegistry - Anchor, Versioning & On-chain Verification", function () {
  const ROOT_V1 = "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456";
  const ROOT_V2 = "0x102cd5517443ea2f50a0cc5b9145301523ffa0e0af6cb4035fe83be77d0e1d58";

  async function deployFixture() {
    const [owner, other] = await ethers.getSigners();
    const Registry = await ethers.getContractFactory("DataIntegrityRegistry");
    const registry = await Registry.deploy();
    const datasetId = ethers.keccak256(ethers.toUtf8Bytes("bang_diem_k65"));
    return { registry, owner, other, datasetId };
  }

  it("Đăng ký Merkle Root mới (version 1) và phát sự kiện RootAnchored", async function () {
    const { registry, owner, datasetId } = await deployFixture();

    await expect(registry.anchorRoot(datasetId, ROOT_V1, "bang_diem_k65.csv", 3, 4096))
      .to.emit(registry, "RootAnchored")
      .withArgs(datasetId, ROOT_V1, "bang_diem_k65.csv", owner.address, 1);

    const rec = await registry.getRecord(datasetId);
    expect(rec.merkleRoot).to.equal(ROOT_V1);
    expect(rec.datasetName).to.equal("bang_diem_k65.csv");
    expect(rec.totalLeaves).to.equal(3);
    expect(rec.chunkSize).to.equal(4096);
    expect(rec.uploader).to.equal(owner.address);
    expect(rec.version).to.equal(1);
    expect(rec.exists).to.equal(true);
  });

  it("Cho phép chủ sở hữu cập nhật phiên bản mới và lưu đầy đủ Audit Trail", async function () {
    const { registry, datasetId } = await deployFixture();

    await registry.anchorRoot(datasetId, ROOT_V1, "bang_diem_k65.csv", 3, 4096);
    await registry.anchorRoot(datasetId, ROOT_V2, "bang_diem_k65_v2.csv", 4, 4096);

    const current = await registry.getRecord(datasetId);
    expect(current.version).to.equal(2);
    expect(current.merkleRoot).to.equal(ROOT_V2);

    const history = await registry.getVersionHistory(datasetId);
    expect(history.length).to.equal(2);
    expect(history[0].version).to.equal(1);
    expect(history[0].merkleRoot).to.equal(ROOT_V1);
    expect(history[1].version).to.equal(2);
    expect(history[1].merkleRoot).to.equal(ROOT_V2);
    expect(await registry.getVersionCount(datasetId)).to.equal(2);
  });

  it("Từ chối cập nhật nếu không phải chủ sở hữu ban đầu", async function () {
    const { registry, other, datasetId } = await deployFixture();

    await registry.anchorRoot(datasetId, ROOT_V1, "bang_diem_k65.csv", 3, 4096);

    await expect(
      registry.connect(other).anchorRoot(datasetId, ROOT_V2, "tampered.csv", 3, 4096)
    ).to.be.revertedWithCustomError(registry, "UnauthorizedUploader");
  });

  it("Từ chối đầu vào không hợp lệ khi anchorRoot", async function () {
    const { registry, datasetId } = await deployFixture();

    await expect(
      registry.anchorRoot(ethers.ZeroHash, ROOT_V1, "a.csv", 1, 64)
    ).to.be.revertedWithCustomError(registry, "InvalidDatasetId");

    await expect(
      registry.anchorRoot(datasetId, ethers.ZeroHash, "a.csv", 1, 64)
    ).to.be.revertedWithCustomError(registry, "InvalidMerkleRoot");

    await expect(
      registry.anchorRoot(datasetId, ROOT_V1, "", 1, 64)
    ).to.be.revertedWithCustomError(registry, "EmptyDatasetName");

    await expect(
      registry.anchorRoot(datasetId, ROOT_V1, "a.csv", 0, 64)
    ).to.be.revertedWithCustomError(registry, "InvalidTotalLeaves");
  });

  it("verifyAgainstDataset xác thực đúng/sai dựa trên Root đã neo và báo lỗi khi dataset chưa tồn tại", async function () {
    const { registry, datasetId } = await deployFixture();

    const l0 = await registry.hashLeaf(ethers.toUtf8Bytes("Block_A"));
    const l1 = await registry.hashLeaf(ethers.toUtf8Bytes("Block_B"));
    const l2 = await registry.hashLeaf(ethers.toUtf8Bytes("Block_C"));
    const proofForL0 = [
      { siblingHash: l1, isLeft: false },
      { siblingHash: l2, isLeft: false },
    ];

    await expect(
      registry.verifyAgainstDataset(datasetId, l0, proofForL0)
    ).to.be.revertedWithCustomError(registry, "DatasetNotFound");

    await registry.anchorRoot(datasetId, ROOT_V1, "golden.txt", 3, 0);

    expect(await registry.verifyAgainstDataset(datasetId, l0, proofForL0)).to.equal(true);

    const tamperedLeaf = await registry.hashLeaf(ethers.toUtf8Bytes("Block_X"));
    expect(await registry.verifyAgainstDataset(datasetId, tamperedLeaf, proofForL0)).to.equal(false);
  });
});
