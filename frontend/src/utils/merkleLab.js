const LEAF_PREFIX = 0x00;
const INTERNAL_PREFIX = 0x01;
const textEncoder = new TextEncoder();

export const GOLDEN_TEST_VECTOR = ["Block_A", "Block_B", "Block_C"];

export const PRESET_DEMO_BLOCKS = [
  "GD#01 | Nguyễn Văn An -> Trần Thị Bình | 15.000.000 VND | Học phí HK1",
  "GD#02 | Lê Hoàng Minh -> Quỹ Học Bổng TLU | 5.000.000 VND | Tài trợ",
  "GD#03 | Phạm Thu Hà -> Phòng Đào Tạo | 2.400.000 VND | Lệ phí thi",
  "GD#04 | Vũ Quốc Bảo -> Thư Viện TLU | 350.000 VND | Phí gia hạn sách",
];

function getSubtleCrypto() {
  const cryptoObj =
    typeof window !== "undefined" ? window.crypto : globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error("Web Crypto API (crypto.subtle) is not available.");
  }
  return cryptoObj.subtle;
}

function bytesToHex(bytes) {
  let hex = "0x";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function hexToBytes32(hex) {
  if (typeof hex !== "string") {
    throw new TypeError("Hash value must be a hex string.");
  }
  const cleanHex = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
  if (cleanHex.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(cleanHex)) {
    throw new Error(`Invalid 32-byte hex hash: ${hex}`);
  }
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    bytes[i] = parseInt(cleanHex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function sha256Hex(buffer) {
  const digest = await getSubtleCrypto().digest("SHA-256", buffer);
  return bytesToHex(new Uint8Array(digest));
}

function toUint8Array(dataBytes) {
  if (dataBytes instanceof Uint8Array) {
    return dataBytes;
  }
  if (dataBytes instanceof ArrayBuffer) {
    return new Uint8Array(dataBytes);
  }
  if (ArrayBuffer.isView(dataBytes)) {
    return new Uint8Array(
      dataBytes.buffer,
      dataBytes.byteOffset,
      dataBytes.byteLength
    );
  }
  throw new TypeError("dataBytes must be a Uint8Array, ArrayBuffer, or TypedArray.");
}

/**
 * Compute leaf hash with 0x00 domain separation: SHA-256(0x00 || dataBytes).
 * @param {Uint8Array | ArrayBuffer | ArrayBufferView} dataBytes
 * @returns {Promise<string>} 0x-prefixed lowercase 66-character hex string.
 */
export async function hashLeaf(dataBytes) {
  const bytes = toUint8Array(dataBytes);
  const payload = new Uint8Array(1 + bytes.length);
  payload[0] = LEAF_PREFIX;
  payload.set(bytes, 1);
  return sha256Hex(payload);
}

/**
 * Compute internal node hash with 0x01 domain separation: SHA-256(0x01 || leftBytes32 || rightBytes32).
 * @param {string} leftHex
 * @param {string} rightHex
 * @returns {Promise<string>} 0x-prefixed lowercase 66-character hex string.
 */
export async function hashInternal(leftHex, rightHex) {
  const leftBytes = hexToBytes32(leftHex);
  const rightBytes = hexToBytes32(rightHex);
  const payload = new Uint8Array(65);
  payload[0] = INTERNAL_PREFIX;
  payload.set(leftBytes, 1);
  payload.set(rightBytes, 33);
  return sha256Hex(payload);
}

function makeNodeId(level, index) {
  return `L${level}-${index}`;
}

/**
 * Build a Merkle Tree from an array of UTF-8 strings using Promote Odd Node.
 * @param {string[]} texts
 * @returns {Promise<{ root: string | null, leafCount: number, levels: Array<Array<{ id: string, level: number, index: number, hash: string, isPromoted: boolean, leftChildId: string | null, rightChildId: string | null }>> }>}
 */
export async function buildMerkleTreeFromTexts(texts = []) {
  if (!Array.isArray(texts) || texts.length === 0) {
    return { root: null, leafCount: 0, levels: [] };
  }

  const leafHashes = await Promise.all(
    texts.map((text) => hashLeaf(textEncoder.encode(String(text ?? ""))))
  );

  const levels = [
    leafHashes.map((hash, index) => ({
      id: makeNodeId(0, index),
      level: 0,
      index,
      hash,
      isPromoted: false,
      leftChildId: null,
      rightChildId: null,
    })),
  ];

  let currentLevel = levels[0];
  let levelIndex = 1;

  while (currentLevel.length > 1) {
    const nextLevelPromises = [];

    for (let i = 0; i < currentLevel.length; i += 2) {
      const nodeIndex = i / 2;
      const leftChild = currentLevel[i];
      const rightChild = currentLevel[i + 1];

      if (!rightChild) {
        nextLevelPromises.push(
          Promise.resolve({
            id: makeNodeId(levelIndex, nodeIndex),
            level: levelIndex,
            index: nodeIndex,
            hash: leftChild.hash,
            isPromoted: true,
            leftChildId: leftChild.id,
            rightChildId: null,
          })
        );
      } else {
        nextLevelPromises.push(
          hashInternal(leftChild.hash, rightChild.hash).then((hash) => ({
            id: makeNodeId(levelIndex, nodeIndex),
            level: levelIndex,
            index: nodeIndex,
            hash,
            isPromoted: false,
            leftChildId: leftChild.id,
            rightChildId: rightChild.id,
          }))
        );
      }
    }

    currentLevel = await Promise.all(nextLevelPromises);
    levels.push(currentLevel);
    levelIndex += 1;
  }

  return {
    root: currentLevel[0].hash,
    leafCount: leafHashes.length,
    levels,
  };
}

/**
 * Compare two Merkle trees and return the Set of node IDs whose hash changed.
 * @param {{ levels?: Array<Array<{ id: string, hash: string }>> } | null} originalTree
 * @param {{ levels?: Array<Array<{ id: string, hash: string }>> } | null} currentTree
 * @returns {Set<string>}
 */
export function getAffectedNodeIds(originalTree, currentTree) {
  const affected = new Set();
  if (!currentTree?.levels?.length) {
    return affected;
  }

  const originalHashById = new Map();
  for (const level of originalTree?.levels ?? []) {
    for (const node of level) {
      originalHashById.set(node.id, node.hash);
    }
  }

  for (const level of currentTree.levels) {
    for (const node of level) {
      if (originalHashById.get(node.id) !== node.hash) {
        affected.add(node.id);
      }
    }
  }

  return affected;
}
