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
