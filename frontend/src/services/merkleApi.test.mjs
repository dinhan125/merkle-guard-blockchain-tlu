/**
 * Kiểm thử đơn vị cho Frontend Web Crypto SHA-256 & Proof Trace (Module 1).
 * Chạy bằng Node.js native test runner: `node --test frontend/src/services/merkleApi.test.mjs`
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  buildProofTraceFromTree,
  bytesToHex,
  hashInternalBrowser,
  hashLeafBrowser,
  verifyProofLocally,
} from "./merkleApi.js";

const enc = new TextEncoder();

test("Frontend Web Crypto SHA-256 khớp 100% Golden Test Vector trong README.md", async () => {
  const l0 = await hashLeafBrowser(enc.encode("Block_A"));
  const l1 = await hashLeafBrowser(enc.encode("Block_B"));
  const l2 = await hashLeafBrowser(enc.encode("Block_C"));

  assert.equal(
    bytesToHex(l0),
    "0xb26b2a33353dfd5235b428a6fce921ed78122d9795c2b3302e370594d7cd5857"
  );
  assert.equal(
    bytesToHex(l1),
    "0xa76ce2c4ff3595d95af3d78fa8a73afbd00df1d140791c41d2f16e58f028c59e"
  );
  assert.equal(
    bytesToHex(l2),
    "0xf12c8529949bfff3c06895e7de7823b6cdf19250891aaea9969593461654733f"
  );

  const p01 = await hashInternalBrowser(l0, l1);
  assert.equal(
    bytesToHex(p01),
    "0x102cd5517443ea2f50a0cc5b9145301523ffa0e0af6cb4035fe83be77d0e1d58"
  );

  const root = await hashInternalBrowser(p01, l2);
  const expectedRoot = "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456";
  assert.equal(bytesToHex(root), expectedRoot);

  // Kiểm tra verifyProofLocally cho cả Leaf #0 và nút lẻ được promote Leaf #2
  const res0 = await verifyProofLocally(
    bytesToHex(l0),
    [
      { siblingHash: bytesToHex(l1), isLeft: false },
      { siblingHash: bytesToHex(l2), isLeft: false },
    ],
    expectedRoot
  );
  assert.equal(res0.valid, true);
  assert.equal(res0.computedRoot, expectedRoot);

  const res2 = await verifyProofLocally(
    bytesToHex(l2),
    [{ siblingHash: bytesToHex(p01), isLeft: true }],
    expectedRoot
  );
  assert.equal(res2.valid, true);

  // Proof bị đảo chiều phải bị từ chối
  const bad = await verifyProofLocally(
    bytesToHex(l2),
    [{ siblingHash: bytesToHex(p01), isLeft: false }],
    expectedRoot
  );
  assert.equal(bad.valid, false);
});

test("buildProofTraceFromTree tạo đúng Active Path, Sibling Path và Promoted Node cho cây lẻ 3 lá", () => {
  const treeData = {
    algorithm: "SHA-256",
    merkleRoot: "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456",
    levels: [
      [
        { id: "L0-N0", level: 0, index: 0, label: "Block_A", hash: "0xb26b2a33353dfd5235b428a6fce921ed78122d9795c2b3302e370594d7cd5857" },
        { id: "L0-N1", level: 0, index: 1, label: "Block_B", hash: "0xa76ce2c4ff3595d95af3d78fa8a73afbd00df1d140791c41d2f16e58f028c59e" },
        { id: "L0-N2", level: 0, index: 2, label: "Block_C", hash: "0xf12c8529949bfff3c06895e7de7823b6cdf19250891aaea9969593461654733f" },
      ],
      [
        { id: "L1-N0", level: 1, index: 0, promoted: false, hash: "0x102cd5517443ea2f50a0cc5b9145301523ffa0e0af6cb4035fe83be77d0e1d58" },
        { id: "L1-N1", level: 1, index: 1, promoted: true, hash: "0xf12c8529949bfff3c06895e7de7823b6cdf19250891aaea9969593461654733f" },
      ],
      [
        { id: "L2-N0", level: 2, index: 0, promoted: false, hash: "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456" },
      ],
    ],
  };

  const trace0 = buildProofTraceFromTree(treeData, 0);
  assert.deepEqual(trace0.trace.activeNodeIds, ["L0-N0", "L1-N0", "L2-N0"]);
  assert.deepEqual(trace0.trace.siblingNodeIds, ["L0-N1", "L1-N1"]);
  assert.equal(trace0.proof.length, 2);

  const trace2 = buildProofTraceFromTree(treeData, 2);
  assert.deepEqual(trace2.trace.activeNodeIds, ["L0-N2", "L1-N1", "L2-N0"]);
  assert.deepEqual(trace2.trace.promotedNodeIds, ["L1-N1"]);
  assert.deepEqual(trace2.trace.siblingNodeIds, ["L1-N0"]);
  assert.equal(trace2.proof.length, 1);
  assert.equal(trace2.proof[0].isLeft, true);
});

test("Regression FE-1 & FE-2: Xử lý cây 1 lá (N=1), lỗi định dạng hex an toàn và chạy ngoài Vite", async () => {
  // Đảm bảo verifyProofLocally trả { valid: false } thay vì throw khi nhận mã hex hỏng
  const malformed = await verifyProofLocally("0xBAD_HEX", [], "0x1234");
  assert.equal(malformed.valid, false);
  assert.equal(malformed.computedRoot, null);

  // Cây 1 lá duy nhất: proof rỗng [] nhưng vẫn hợp lệ
  const singleHash = bytesToHex(await hashLeafBrowser(enc.encode("ONLY_LEAF")));
  const singleTree = {
    algorithm: "SHA-256",
    merkleRoot: singleHash,
    levels: [[{ id: "L0-N0", level: 0, index: 0, label: "ONLY_LEAF", hash: singleHash }]],
  };
  const trace0 = buildProofTraceFromTree(singleTree, 0);
  assert.deepEqual(trace0.proof, []);
  assert.deepEqual(trace0.trace.activeNodeIds, ["L0-N0"]);
  assert.deepEqual(trace0.trace.siblingNodeIds, []);
  const checkSingle = await verifyProofLocally(singleHash, trace0.proof, singleHash);
  assert.equal(checkSingle.valid, true);
});

