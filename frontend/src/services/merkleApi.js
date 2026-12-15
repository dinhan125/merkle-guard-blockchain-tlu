/**
 * Dịch vụ giao tiếp Backend FastAPI và tiện ích mật mã SHA-256 trình duyệt (Module 1).
 * Tuân thủ tuyệt đối chuẩn SHA-256 + Domain Separation (0x00 / 0x01) trong Mục 3 README.md.
 */

const API_BASE = import.meta.env?.VITE_API_BASE_URL || "";

export function shortHash(hex, prefixLen = 10, suffixLen = 6) {
  if (!hex || typeof hex !== "string") return "";
  if (hex.length <= prefixLen + suffixLen + 3) return hex;
  return `${hex.slice(0, prefixLen)}...${hex.slice(-suffixLen)}`;
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function hexToBytes(hexStr) {
  if (typeof hexStr !== "string") {
    throw new Error("Mã băm phải là chuỗi hex.");
  }
  const clean = hexStr.trim().replace(/^0x/i, "");
  if (clean.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(clean)) {
    throw new Error(`Mã băm SHA-256 không hợp lệ: ${hexStr}`);
  }
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function bytesToHex(bytes) {
  return (
    "0x" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

async function sha256(bytes) {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Trình duyệt không hỗ trợ Web Crypto API (crypto.subtle).");
  }
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return new Uint8Array(digest);
}

export async function hashLeafBrowser(dataBytes) {
  const payload = new Uint8Array(1 + dataBytes.length);
  payload[0] = 0x00;
  payload.set(dataBytes, 1);
  return sha256(payload);
}

export async function hashInternalBrowser(leftBytes, rightBytes) {
  if (leftBytes.length !== 32 || rightBytes.length !== 32) {
    throw new Error("Left và Right hash phải có độ dài đúng 32 bytes.");
  }
  const payload = new Uint8Array(65);
  payload[0] = 0x01;
  payload.set(leftBytes, 1);
  payload.set(rightBytes, 33);
  return sha256(payload);
}

/**
 * Xác thực độc lập Merkle Proof ngay trên trình duyệt (Web Crypto SHA-256)
 * đối xứng 100% với Python Core và Solidity `verifyInclusionProof`.
 */
export async function verifyProofLocally(leafHashHex, proofSteps, expectedRootHex) {
  try {
    let computed = hexToBytes(leafHashHex);
    const expected = bytesToHex(hexToBytes(expectedRootHex));

    for (const step of proofSteps) {
      const sibling = hexToBytes(step.siblingHash);
      computed = step.isLeft
        ? await hashInternalBrowser(sibling, computed)
        : await hashInternalBrowser(computed, sibling);
    }

    const computedHex = bytesToHex(computed);
    return {
      valid: computedHex === expected,
      computedRoot: computedHex,
    };
  } catch {
    return {
      valid: false,
      computedRoot: null,
    };
  }
}

/**
 * Trích xuất Trace (Active Path + Sibling Path) phía client trực tiếp từ dữ liệu `levels`
 * đã nhận từ Backend, giúp tương tác tô sáng đường đi trên sơ đồ cây phản hồi tức thì (0ms),
 * đồng thời khớp 100% với API POST /api/merkle/proof.
 */
export function buildProofTraceFromTree(treeData, leafIndex) {
  if (!treeData || !Array.isArray(treeData.levels) || treeData.levels.length === 0) {
    return null;
  }
  const leafLevel = treeData.levels[0];
  if (leafIndex < 0 || leafIndex >= leafLevel.length) {
    return null;
  }

  const leaf = leafLevel[leafIndex];
  const activeNodeIds = [leaf.id];
  const siblingNodeIds = [];
  const promotedNodeIds = [];
  const proof = [];
  const steps = [];

  let idx = leafIndex;
  for (let levelIdx = 0; levelIdx < treeData.levels.length - 1; levelIdx++) {
    const level = treeData.levels[levelIdx];
    const nextLevel = treeData.levels[levelIdx + 1];
    const parentIdx = Math.floor(idx / 2);
    const parentNode = nextLevel[parentIdx];
    const currentNode = level[idx];

    const isRightChild = idx % 2 === 1;
    if (isRightChild) {
      const sibling = level[idx - 1];
      siblingNodeIds.push(sibling.id);
      const stepNumber = proof.length + 1;
      proof.push({ siblingHash: sibling.hash, isLeft: true });
      steps.push({
        step: stepNumber,
        level: levelIdx,
        action: "hash_internal",
        siblingNodeId: sibling.id,
        siblingIndex: sibling.index,
        siblingHash: sibling.hash,
        isLeft: true,
        leftHash: sibling.hash,
        rightHash: currentNode.hash,
        parentNodeId: parentNode.id,
        parentHash: parentNode.hash,
      });
    } else if (idx + 1 < level.length) {
      const sibling = level[idx + 1];
      siblingNodeIds.push(sibling.id);
      const stepNumber = proof.length + 1;
      proof.push({ siblingHash: sibling.hash, isLeft: false });
      steps.push({
        step: stepNumber,
        level: levelIdx,
        action: "hash_internal",
        siblingNodeId: sibling.id,
        siblingIndex: sibling.index,
        siblingHash: sibling.hash,
        isLeft: false,
        leftHash: currentNode.hash,
        rightHash: sibling.hash,
        parentNodeId: parentNode.id,
        parentHash: parentNode.hash,
      });
    } else {
      promotedNodeIds.push(parentNode.id);
      steps.push({
        step: null,
        level: levelIdx,
        action: "promote",
        siblingNodeId: null,
        siblingIndex: null,
        siblingHash: null,
        isLeft: null,
        leftHash: currentNode.hash,
        rightHash: null,
        parentNodeId: parentNode.id,
        parentHash: parentNode.hash,
      });
    }

    activeNodeIds.push(parentNode.id);
    idx = parentIdx;
  }

  return {
    algorithm: treeData.algorithm || "SHA-256",
    leafIndex,
    leafLabel: leaf.label || `Leaf #${leafIndex}`,
    leafHash: leaf.hash,
    merkleRoot: treeData.merkleRoot,
    proof,
    trace: {
      selectedNodeId: leaf.id,
      activeNodeIds,
      siblingNodeIds,
      promotedNodeIds,
      steps,
    },
  };
}

async function parseApiResponse(response) {
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!response.ok) {
    const detail = json?.detail || text || `HTTP ${response.status}`;
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return json;
}

export async function checkBackendHealth() {
  const response = await fetch(`${API_BASE}/api/health`);
  return parseApiResponse(response);
}

export async function buildTreeFromFile(file, chunkSize) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("chunk_size", String(chunkSize));

  const response = await fetch(`${API_BASE}/api/merkle/file`, {
    method: "POST",
    body: formData,
  });
  return parseApiResponse(response);
}

export async function buildTreeFromMultiFiles(files, { sortByName = false, datasetName = "multi-file-dataset" } = {}) {
  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file);
  }
  formData.append("sort_by_name", String(sortByName));
  formData.append("dataset_name", datasetName);

  const response = await fetch(`${API_BASE}/api/merkle/multi-files`, {
    method: "POST",
    body: formData,
  });
  return parseApiResponse(response);
}

export async function buildTreeFromBlocks(blocks, { labels = null, datasetName = "text-blocks" } = {}) {
  const response = await fetch(`${API_BASE}/api/merkle/blocks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      blocks,
      labels,
      datasetName,
    }),
  });
  return parseApiResponse(response);
}

export async function fetchProofWithTrace(leafHashes, leafIndex, labels = null) {
  const response = await fetch(`${API_BASE}/api/merkle/proof`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      leafHashes,
      leafIndex,
      labels,
    }),
  });
  return parseApiResponse(response);
}
