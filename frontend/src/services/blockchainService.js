import { ethers } from "ethers";
import DataIntegrityRegistryArtifact from "../contracts/DataIntegrityRegistry.json";
import contractAddresses from "../contracts/contract-address.json";

export const HARDHAT_CHAIN_ID = 31337;
export const HARDHAT_CHAIN_HEX = "0x7a69";
export const LOCAL_RPC_URL = "http://127.0.0.1:8545";

export function getContractAddress() {
  return contractAddresses.DataIntegrityRegistry;
}

export function computeDatasetId(nameOrId) {
  const trimmed = (nameOrId || "").trim();
  if (!trimmed) {
    throw new Error("Vui lòng nhập tên tập dữ liệu hoặc datasetId.");
  }
  if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return ethers.keccak256(ethers.toUtf8Bytes(trimmed));
}

export function formatContractError(err) {
  if (!err) return "Lỗi không xác định.";
  if (err.code === 4001 || err.code === "ACTION_REJECTED") {
    return "Người dùng đã từ chối ký giao dịch trên MetaMask.";
  }
  const msg = err.shortMessage || err.reason || err.message || String(err);
  if (msg.includes("UnauthorizedUploader")) {
    return "Từ chối cập nhật: Ví hiện tại không phải chủ sở hữu ban đầu của datasetId này.";
  }
  if (msg.includes("DatasetNotFound")) {
    return "Không tìm thấy datasetId này trên Smart Contract.";
  }
  if (msg.includes("InvalidMerkleRoot")) {
    return "Merkle Root không hợp lệ (không được bằng 0x0).";
  }
  if (msg.includes("EmptyDatasetName")) {
    return "Tên tập dữ liệu không được để trống.";
  }
  if (msg.includes("InvalidTotalLeaves")) {
    return "Số lượng nút lá (totalLeaves) phải lớn hơn 0.";
  }
  return msg;
}

export async function switchToHardhatNetwork() {
  if (!window.ethereum) return;
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: HARDHAT_CHAIN_HEX }],
    });
  } catch (switchErr) {
    if (switchErr.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: HARDHAT_CHAIN_HEX,
            chainName: "Hardhat Localhost (31337)",
            rpcUrls: [LOCAL_RPC_URL],
            nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
          },
        ],
      });
    } else {
      throw switchErr;
    }
  }
}

export async function connectWallet() {
  if (!window.ethereum) {
    throw new Error("Không tìm thấy ví MetaMask. Vui lòng cài đặt tiện ích MetaMask trên trình duyệt.");
  }
  await window.ethereum.request({ method: "eth_requestAccounts" });
  const provider = new ethers.BrowserProvider(window.ethereum);
  let network = await provider.getNetwork();

  if (Number(network.chainId) !== HARDHAT_CHAIN_ID) {
    await switchToHardhatNetwork();
    network = await new ethers.BrowserProvider(window.ethereum).getNetwork();
  }

  const signer = await new ethers.BrowserProvider(window.ethereum).getSigner();
  const address = await signer.getAddress();

  return {
    address,
    chainId: Number(network.chainId),
  };
}

function getReadOnlyContract() {
  const provider = window.ethereum
    ? new ethers.BrowserProvider(window.ethereum)
    : new ethers.JsonRpcProvider(LOCAL_RPC_URL);
  return new ethers.Contract(
    getContractAddress(),
    DataIntegrityRegistryArtifact.abi,
    provider
  );
}

async function getSignedContract() {
  if (!window.ethereum) {
    throw new Error("Vui lòng kết nối ví MetaMask trước khi thực hiện giao dịch.");
  }
  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  return new ethers.Contract(
    getContractAddress(),
    DataIntegrityRegistryArtifact.abi,
    signer
  );
}

export async function anchorRoot({
  datasetIdOrName,
  merkleRoot,
  datasetName,
  totalLeaves,
  chunkSize,
}) {
  const datasetId = computeDatasetId(datasetIdOrName || datasetName);
  if (!/^0x[0-9a-fA-F]{64}$/.test((merkleRoot || "").trim())) {
    throw new Error("Merkle Root phải là chuỗi hex 32-byte (0x + 64 ký tự hex).");
  }
  const contract = await getSignedContract();
  const tx = await contract.anchorRoot(
    datasetId,
    merkleRoot.trim(),
    datasetName.trim(),
    BigInt(totalLeaves),
    BigInt(chunkSize || 0)
  );
  const receipt = await tx.wait();
  return {
    txHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    datasetId,
  };
}

function normalizeRecord(rec) {
  return {
    merkleRoot: rec.merkleRoot,
    datasetName: rec.datasetName,
    totalLeaves: Number(rec.totalLeaves),
    chunkSize: Number(rec.chunkSize),
    uploader: rec.uploader,
    version: Number(rec.version),
    anchoredAt: Number(rec.anchoredAt),
    exists: rec.exists,
  };
}

export async function getDatasetWithHistory(datasetIdOrName) {
  const datasetId = computeDatasetId(datasetIdOrName);
  const contract = getReadOnlyContract();
  const record = await contract.getRecord(datasetId);
  const history = await contract.getVersionHistory(datasetId);
  return {
    datasetId,
    current: normalizeRecord(record),
    history: history.map(normalizeRecord),
  };
}

export async function verifyProofOnChain({
  datasetIdOrName,
  leafHash,
  proof,
  expectedRoot,
}) {
  if (!/^0x[0-9a-fA-F]{64}$/.test((leafHash || "").trim())) {
    throw new Error("leafHash phải là chuỗi hex 32-byte hợp lệ.");
  }
  if (!Array.isArray(proof)) {
    throw new Error("proof phải là một mảng JSON các bước { siblingHash, isLeft }.");
  }

  const normalizedProof = proof.map((step) => ({
    siblingHash: step.siblingHash,
    isLeft: Boolean(step.isLeft),
  }));

  const contract = getReadOnlyContract();
  if (datasetIdOrName && datasetIdOrName.trim()) {
    const datasetId = computeDatasetId(datasetIdOrName);
    return await contract.verifyAgainstDataset(
      datasetId,
      leafHash.trim(),
      normalizedProof
    );
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test((expectedRoot || "").trim())) {
    throw new Error("Cần nhập datasetId hoặc expectedRoot hợp lệ để xác thực.");
  }
  return await contract.verifyInclusionProof(
    leafHash.trim(),
    normalizedProof,
    expectedRoot.trim()
  );
}
